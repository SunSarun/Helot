"""Telegram /start subscriptions.

People opt in by sending /start to the CRM's bot. Each private chat is stored in
telegram_subscribers and linked to a client contact when the CRM can tell who it is:

1. an invite link (t.me/<bot>?start=<token>) that staff copied for that contact,
2. the Telegram username saved on the contact, or
3. a phone number the person shares with the bot's "Share phone number" button.

Anyone not matched stays in the subscriber list until staff link them to a contact.
Campaigns deliver only to linked, active subscribers (plus chat IDs entered by hand),
and /stop or blocking the bot stops delivery.

Updates are read with getUpdates long polling, so no public webhook URL is needed.
A PostgreSQL advisory lock makes sure only one process polls at a time.
"""

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import logging
import re
import secrets
import time
import zlib

from psycopg import connect

from . import access, database, telegram, telegram_alerts  # telegram_chat imports this module, so it loads where it is used
from .database import get_connection, lock_writes

LOGGER = logging.getLogger(__name__)
POLL_LOCK = 410921507324
CAMPAIGN_LOCK_SPACE = 4109215
POLL_TIMEOUT = 25
LISTENING_WINDOW = timedelta(seconds=POLL_TIMEOUT * 3)
ALLOWED_UPDATES = ["message", "my_chat_member"]
MAX_UPDATE_BYTES = 4 * 1024 * 1024
START = re.compile(r"/start(?:@[A-Za-z0-9_]{1,32})?(?:\s+([A-Za-z0-9_-]{1,64}))?\s*")
STOP = re.compile(r"/stop(?:@[A-Za-z0-9_]{1,32})?\s*")
CHAT_ID = re.compile(r"-?[0-9]{1,20}")

ERROR_MESSAGES = {
    "unauthorized": "Telegram did not accept the bot token. Save a new token in Settings.",
    "conflict": "Another program is reading this bot's messages, or a webhook is set. Use this bot only with the CRM.",
    "rate_limited": "Telegram asked the CRM to slow down. It will try again shortly.",
    "invalid": "Telegram rejected the request.",
    "unavailable": "Could not reach Telegram. The CRM will try again.",
}

WELCOME_LINKED = "Hello {name}, you're connected to Shalom Solution on Telegram. Updates from your consulting team will arrive here. Send /stop at any time to unsubscribe."
WELCOME_UNLINKED = "Thanks for subscribing to Shalom Solution updates. To connect this chat to your client record, tap \"Share phone number\" below. Send /stop at any time to unsubscribe."
PHONE_LINKED = "Thanks, your phone number is connected. Updates from your consulting team will arrive here."
PHONE_UNMATCHED = "Thanks. Our team will connect this chat to your client record shortly."
PHONE_NOT_OWN = "Please use the \"Share phone number\" button to share your own number."
STOPPED = "You won't receive more updates from Shalom Solution. Send /start to subscribe again."
SHARE_PHONE_KEYBOARD = {
    "keyboard": [[{"text": "Share phone number", "request_contact": True}]],
    "resize_keyboard": True,
    "one_time_keyboard": True,
}


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _state(conn):
    return conn.execute("SELECT * FROM telegram_bot_state WHERE singleton").fetchone()


def _sender_fields(sender):
    username = sender.get("username") if isinstance(sender.get("username"), str) else ""
    first = sender.get("first_name") if isinstance(sender.get("first_name"), str) else ""
    last = sender.get("last_name") if isinstance(sender.get("last_name"), str) else ""
    user_id = sender.get("id")
    return {
        "telegram_user_id": str(user_id) if type(user_id) is int else "",
        "username": username[:32] if telegram.USERNAME_PATTERN.fullmatch(username) else "",
        "display_name": " ".join(part for part in (first, last) if part).strip()[:128],
    }


def _upsert_subscriber(conn, chat_id, sender, *, activate):
    fields = _sender_fields(sender)
    timestamp = _now()
    conn.execute(
        """
        INSERT INTO telegram_subscribers (chat_id, telegram_user_id, username, display_name, status, started_at, updated_at)
        VALUES (?, ?, ?, ?, 'Active', ?, ?)
        ON CONFLICT (chat_id) DO UPDATE SET
            telegram_user_id = EXCLUDED.telegram_user_id,
            username = EXCLUDED.username,
            display_name = EXCLUDED.display_name,
            status = CASE WHEN ? THEN 'Active' ELSE telegram_subscribers.status END,
            updated_at = EXCLUDED.updated_at
        """,
        (chat_id, fields["telegram_user_id"], fields["username"], fields["display_name"], timestamp, timestamp, activate),
    )
    return conn.execute("SELECT * FROM telegram_subscribers WHERE chat_id = ?", (chat_id,)).fetchone()


def _link(conn, chat_id, contact_id):
    """Link a chat to one contact. A contact has at most one linked chat."""
    timestamp = _now()
    if contact_id:
        conn.execute(
            "UPDATE telegram_subscribers SET contact_id = NULL, updated_at = ? WHERE contact_id = ? AND chat_id <> ?",
            (timestamp, contact_id, chat_id),
        )
    conn.execute(
        "UPDATE telegram_subscribers SET contact_id = ?, updated_at = ? WHERE chat_id = ?",
        (contact_id, timestamp, chat_id),
    )


def mark_stopped(chat_id, conn=None, *, kind="blocked", at=None, request_id=""):
    """Stop delivery to a chat after /stop (kind "stopped"), a block, or a send that Telegram refused.
    The first of these also marks the end of the conversation."""
    from . import telegram_chat

    def stop(connection):
        timestamp = _now()
        if connection.execute(
            "SELECT 1 FROM telegram_subscribers WHERE chat_id = ? AND status = 'Active' FOR UPDATE", (chat_id,),
        ).fetchone():
            telegram_chat.record(connection, chat_id, kind, at=at, request_id=request_id)
        connection.execute(
            "UPDATE telegram_subscribers SET status = 'Stopped', updated_at = ? WHERE chat_id = ?",
            (timestamp, chat_id),
        )
        # Chat IDs typed in by hand must not keep receiving messages either.
        connection.execute("UPDATE client_contacts SET telegram_chat_id = '' WHERE telegram_chat_id = ?", (chat_id,))
        connection.execute(
            "UPDATE campaign_recipients SET telegram_chat_id = '' WHERE telegram_chat_id = ? AND status = 'Pending'",
            (chat_id,),
        )
        telegram_alerts.switch_chat(connection, chat_id, False)
    if conn is not None:
        stop(conn)
    else:
        with get_connection() as connection:
            stop(connection)


def _claimable(conn, contact_id, chat_id):
    """Automatic matching never takes a contact away from someone else's active chat."""
    return contact_id and conn.execute(
        "SELECT 1 FROM telegram_subscribers WHERE contact_id = ? AND chat_id <> ? AND status = 'Active'",
        (contact_id, chat_id),
    ).fetchone() is None


def _contact_by_invite(conn, token):
    """Invite links work once, so a forwarded link cannot take over a contact later."""
    row = conn.execute("SELECT contact_id FROM telegram_invites WHERE token = ?", (token,)).fetchone()
    if not row:
        return None
    conn.execute("DELETE FROM telegram_invites WHERE token = ?", (token,))
    return row["contact_id"] if _contact_exists(conn, row["contact_id"]) else None


def _contact_exists(conn, contact_id):
    row = conn.execute("SELECT 1 FROM company_contacts WHERE id = ? AND archived = 0", (contact_id,)).fetchone()
    return row is not None


def _unique(rows):
    ids = {row["id"] for row in rows}
    return ids.pop() if len(ids) == 1 else None


def _contact_by_username(conn, username):
    if not username:
        return None
    return _unique(conn.execute(
        "SELECT id FROM company_contacts WHERE archived = 0 AND lower(telegram_username) = lower(?)",
        (username,),
    ).fetchall())


def _contact_by_phone(conn, phone):
    from .campaigns import _telegram_destination

    number = _telegram_destination(phone)
    if not number.startswith("+"):
        return None
    candidates = [
        {"id": row["id"]}
        for row in conn.execute("SELECT id, phone FROM company_contacts WHERE archived = 0 AND phone <> ''")
        if _telegram_destination(row["phone"]) == number
    ]
    return _unique(candidates)


def _contact_name(conn, contact_id):
    if not contact_id:
        return ""
    row = conn.execute("SELECT name FROM company_contacts WHERE id = ?", (contact_id,)).fetchone()
    return row["name"] if row else ""


def _handle_message(conn, message, replies, update_id):
    from . import telegram_chat
    chat = message.get("chat") if isinstance(message.get("chat"), dict) else {}
    sender = message.get("from") if isinstance(message.get("from"), dict) else {}
    if chat.get("type") != "private" or type(chat.get("id")) is not int or sender.get("is_bot"):
        return
    chat_id = str(chat["id"])
    text = message.get("text") if isinstance(message.get("text"), str) else ""
    account = telegram_alerts.chat_account(conn, chat_id)
    subscribed = conn.execute("SELECT status FROM telegram_subscribers WHERE chat_id = ?", (chat_id,)).fetchone()
    active = bool(subscribed) and subscribed["status"] == "Active"
    # Where this message goes in the conversation. Repeating /start or /stop changes nothing, so it is only text.
    entry = {"at": message.get("date"), "request_id": str(update_id)}
    # Staff use the bot for notifications only: they are not client contacts to match or list as subscribers.
    staff_only = account and access.allows(account["role"], "internalChat") and not subscribed

    start = START.fullmatch(text)
    token = start[1] if start else None
    connected = telegram_alerts.accept_link(conn, token, chat_id, _sender_fields(sender)["display_name"]) if token else None
    invited = _contact_by_invite(conn, token) if token and not connected else None
    if connected:
        telegram_chat.record(conn, chat_id, "text", "/start", **entry)
        replies.append({"chat_id": chat_id, "text": connected})
    elif start and staff_only and not invited:
        # Also when they open their own connect link again: it is used up, but they are still connected.
        telegram_alerts.switch_chat(conn, chat_id, True)
        replies.append({"chat_id": chat_id, "text": telegram_alerts.text("turned_on", account["language"])})
    elif start:
        telegram_alerts.switch_chat(conn, chat_id, True)
        subscriber = _upsert_subscriber(conn, chat_id, sender, activate=True)
        contact_id = invited
        if not contact_id and not subscriber["contact_id"]:
            contact_id = _contact_by_username(conn, subscriber["username"])
        if not _claimable(conn, contact_id, chat_id):
            contact_id = None
        if contact_id:
            _link(conn, chat_id, contact_id)
        linked = contact_id or subscriber["contact_id"]
        telegram_chat.record(conn, chat_id, "text" if active else "start", "/start" if active else "", **entry)
        if linked:
            name = _contact_name(conn, linked) or subscriber["display_name"] or "there"
            replies.append({"chat_id": chat_id, "text": WELCOME_LINKED.format(name=name), "reply_markup": {"remove_keyboard": True}})
        else:
            replies.append({"chat_id": chat_id, "text": WELCOME_UNLINKED, "reply_markup": SHARE_PHONE_KEYBOARD})
    elif STOP.fullmatch(text):
        if not staff_only:
            _upsert_subscriber(conn, chat_id, sender, activate=False)
        if subscribed and not active:
            telegram_chat.record(conn, chat_id, "text", "/stop", **entry)
        mark_stopped(chat_id, conn, kind="stopped", **entry)
        replies.append({"chat_id": chat_id, "text": STOPPED, "reply_markup": {"remove_keyboard": True}})
    elif isinstance(message.get("contact"), dict):
        shared = message["contact"]
        if shared.get("user_id") != sender.get("id") or not isinstance(shared.get("phone_number"), str):
            telegram_chat.record(conn, chat_id, "contact", **entry)
            replies.append({"chat_id": chat_id, "text": PHONE_NOT_OWN})
            return
        subscriber = _upsert_subscriber(conn, chat_id, sender, activate=True)
        phone = re.sub(r"[^\d+]", "", shared["phone_number"])[:20]
        phone = phone if phone.startswith("+") else f"+{phone}"
        conn.execute("UPDATE telegram_subscribers SET phone = ? WHERE chat_id = ?", (phone, chat_id))
        contact_id = subscriber["contact_id"] or _contact_by_phone(conn, phone)
        if not subscriber["contact_id"] and not _claimable(conn, contact_id, chat_id):
            contact_id = None
        if contact_id and not subscriber["contact_id"]:
            _link(conn, chat_id, contact_id)
        if not active:
            telegram_chat.record(conn, chat_id, "start", at=entry["at"], request_id=f"{update_id}-start")
        telegram_chat.record(conn, chat_id, "phone", phone, **entry)
        replies.append({
            "chat_id": chat_id, "text": PHONE_LINKED if contact_id else PHONE_UNMATCHED,
            "reply_markup": {"remove_keyboard": True},
        })
    else:
        telegram_chat.receive(conn, chat_id, message, update_id)


def _handle_membership(conn, change, update_id):
    chat = change.get("chat") if isinstance(change.get("chat"), dict) else {}
    new = change.get("new_chat_member") if isinstance(change.get("new_chat_member"), dict) else {}
    if chat.get("type") == "private" and type(chat.get("id")) is int and new.get("status") == "kicked":
        mark_stopped(str(chat["id"]), conn, at=change.get("date"), request_id=str(update_id))


def process_updates(conn, updates):
    """Apply Bot API updates and return the replies to send once the transaction commits."""
    replies = []
    for update in updates:
        if isinstance(update.get("message"), dict):
            _handle_message(conn, update["message"], replies, update.get("update_id"))
        elif isinstance(update.get("my_chat_member"), dict):
            _handle_membership(conn, update["my_chat_member"], update.get("update_id"))
    return replies


def remember_bot(bot_id, username):
    """Record the bot's identity. A different bot starts reading updates from the beginning."""
    with get_connection() as conn:
        lock_writes(conn, "telegram_bot_state")
        state = _state(conn)
        if state["bot_id"] != bot_id:
            conn.execute(
                "UPDATE telegram_bot_state SET bot_id = ?, bot_username = ?, update_offset = 0, last_error = '' WHERE singleton",
                (bot_id, username or ""),
            )
        else:
            conn.execute("UPDATE telegram_bot_state SET bot_username = ? WHERE singleton", (username or "",))


def forget_bot():
    with get_connection() as conn:
        conn.execute(
            "UPDATE telegram_bot_state SET bot_id = '', bot_username = '', update_offset = 0, last_poll_at = '', last_error = '' WHERE singleton"
        )


def _record_error(kind):
    with get_connection() as conn:
        conn.execute(
            "UPDATE telegram_bot_state SET last_error = ? WHERE singleton",
            (ERROR_MESSAGES.get(kind, ERROR_MESSAGES["unavailable"]),),
        )


def _identify(token):
    bot = telegram.call(token, "getMe")
    bot_id = bot.get("id") if isinstance(bot, dict) else None
    if type(bot_id) is not int:
        raise telegram.TelegramError("unavailable")
    username = bot.get("username") if isinstance(bot.get("username"), str) else ""
    remember_bot(str(bot_id), username if telegram.USERNAME_PATTERN.fullmatch(username) else "")


def _bot_id(token):
    """A bot token starts with the bot's numeric ID."""
    return token.partition(":")[0]


def sync_once(token, timeout=0):
    """Read and apply one batch of updates. Returns the number of updates applied."""
    from . import telegram_chat
    with get_connection() as conn:
        state = _state(conn)
    if state["bot_id"] != _bot_id(token):
        _identify(token)
        with get_connection() as conn:
            state = _state(conn)
    updates = telegram.call(
        token, "getUpdates",
        {"offset": state["update_offset"], "timeout": timeout, "limit": 100, "allowed_updates": ALLOWED_UPDATES},
        timeout=timeout + 10, max_bytes=MAX_UPDATE_BYTES,
    )
    if not isinstance(updates, list):
        raise telegram.TelegramError("unavailable")
    updates = [update for update in updates if isinstance(update, dict) and type(update.get("update_id")) is int]
    with get_connection() as conn:
        lock_writes(conn, "telegram_bot_state")
        lock_writes(conn, "telegram_subscribers")
        current = _state(conn)
        if current["bot_id"] != _bot_id(token):
            return 0
        offset = current["update_offset"]
        fresh = sorted((update for update in updates if update["update_id"] >= offset), key=lambda update: update["update_id"])
        replies = process_updates(conn, fresh)
        next_offset = max([offset, *(update["update_id"] + 1 for update in fresh)])
        conn.execute(
            "UPDATE telegram_bot_state SET update_offset = ?, last_poll_at = ?, last_error = '' WHERE singleton",
            (next_offset, _now()),
        )
    # Replies go out after the commit, so a failed reply never replays an update.
    for reply in replies:
        outcome = "Sent"
        try:
            telegram.call(token, "sendMessage", reply)
        except telegram.TelegramError as error:
            outcome = "Unknown" if error.kind == "unavailable" else "Failed"
            if error.kind == "blocked":
                mark_stopped(reply["chat_id"])
        with get_connection() as conn:
            telegram_chat.record(conn, reply["chat_id"], "bot", reply["text"], status=outcome)
    return len(fresh)


@contextmanager
def _session_lock(*keys):
    """Hold a session advisory lock on a dedicated connection. Yields whether it was acquired."""
    with connect(database.DATABASE.postgres_dsn, autocommit=True, connect_timeout=5) as conn:
        placeholders = ", ".join("%s" for _ in keys)
        acquired = conn.execute(f"SELECT pg_try_advisory_lock({placeholders})", keys).fetchone()[0]
        try:
            yield conn if acquired else None
        finally:
            if acquired:
                conn.execute(f"SELECT pg_advisory_unlock({placeholders})", keys)


def sync_if_idle():
    """Apply waiting updates now unless the polling worker is already reading them."""
    token = telegram.current_token()
    if not token:
        return
    with _session_lock(POLL_LOCK) as lock:
        if lock is None:
            return
        try:
            sync_once(token, timeout=0)
        except telegram.TelegramError as error:
            _record_error(error.kind)


@contextmanager
def campaign_send_lock(campaign_id):
    """Prevent two sends of the same campaign from running at once."""
    key = zlib.crc32(campaign_id.encode("utf-8")) - 2**31
    with _session_lock(CAMPAIGN_LOCK_SPACE, key) as lock:
        yield lock is not None


def run_forever():
    """Long-poll Telegram for /start messages. Several copies may run; only one polls."""
    backoff = 1
    while True:
        token = telegram.current_token()
        if not token:
            time.sleep(15)
            continue
        try:
            with _session_lock(POLL_LOCK) as lock:
                if lock is None:
                    time.sleep(30)
                    continue
                LOGGER.info("Listening for Telegram /start messages.")
                _identify(token)
                while telegram.current_token() == token:
                    lock.execute("SELECT 1")
                    sync_once(token, timeout=POLL_TIMEOUT)
                    backoff = 1
        except telegram.TelegramError as error:
            LOGGER.warning("Telegram polling paused: %s", error.kind)
            try:
                _record_error(error.kind)
            except Exception:
                LOGGER.exception("Could not record the Telegram polling error.")
            wait = error.retry_after if error.kind == "rate_limited" else backoff
            time.sleep(min(max(wait, backoff), 300))
            backoff = min(backoff * 2, 300)
        except Exception:
            LOGGER.exception("Telegram polling stopped unexpectedly; restarting.")
            time.sleep(backoff)
            backoff = min(backoff * 2, 300)


def chat_ids_for(conn, contact_ids):
    """Map contact IDs to the chat each one can receive messages in."""
    contact_ids = list(dict.fromkeys(contact_ids))
    if not contact_ids:
        return {}
    chats = {
        row["contact_id"]: row["chat_id"]
        for row in conn.execute(
            "SELECT contact_id, chat_id FROM telegram_subscribers WHERE status = 'Active' AND contact_id = ANY(?)",
            (contact_ids,),
        )
    }
    for row in conn.execute(
        """
        SELECT c.id, c.telegram_chat_id FROM client_contacts c
        WHERE c.id = ANY(?) AND c.telegram_chat_id <> ''
          AND NOT EXISTS (SELECT 1 FROM telegram_subscribers s WHERE s.chat_id = c.telegram_chat_id AND s.status = 'Stopped')
        """,
        (contact_ids,),
    ):
        chats.setdefault(row["id"], row["telegram_chat_id"])
    return chats


def _visible_contacts(conn, clients):
    from .campaigns import _contacts

    return {contact["id"]: contact for contact in _contacts(conn, clients)}


def status(conn=None):
    def read(connection):
        state = _state(connection)
        token = telegram.current_token()
        current = bool(token) and state["bot_id"] == _bot_id(token)
        last = state["last_poll_at"] if current else ""
        listening = bool(last) and datetime.now(timezone.utc) - datetime.fromisoformat(last) < LISTENING_WINDOW
        return {
            "tokenConfigured": bool(token),
            "botUsername": state["bot_username"] if current else "",
            "listening": listening,
            "lastPollAt": last,
            "lastError": state["last_error"] if current else "",
        }
    if conn is not None:
        return read(conn)
    with get_connection() as connection:
        return read(connection)


def list_subscribers(clients):
    with get_connection() as conn:
        contacts = _visible_contacts(conn, clients)
        subscribers = []
        for row in conn.execute("SELECT * FROM telegram_subscribers ORDER BY updated_at DESC, chat_id"):
            contact = contacts.get(row["contact_id"]) if row["contact_id"] else None
            if row["contact_id"] and not contact:
                continue  # Linked to a client this role cannot see.
            subscribers.append({
                "chatId": row["chat_id"],
                "username": row["username"],
                "displayName": row["display_name"],
                "phone": row["phone"],
                "status": row["status"],
                "startedAt": row["started_at"],
                "updatedAt": row["updated_at"],
                "contactId": row["contact_id"] or "",
                "contactName": contact["name"] if contact else "",
                "clientName": contact["clientName"] if contact else "",
            })
        return {**status(conn), "subscribers": subscribers}


def link_subscriber(chat_id, payload, clients):
    contact_id = payload.get("contactId")
    if not CHAT_ID.fullmatch(chat_id) or not (contact_id is None or isinstance(contact_id, str)):
        raise ValueError("Choose a contact for this Telegram subscriber.")
    with get_connection() as conn:
        lock_writes(conn, "telegram_subscribers")
        contacts = _visible_contacts(conn, clients)
        row = conn.execute("SELECT * FROM telegram_subscribers WHERE chat_id = ?", (chat_id,)).fetchone()
        if not row or (row["contact_id"] and row["contact_id"] not in contacts):
            return None
        if contact_id:
            contact = contacts.get(contact_id)
            if not contact or contact["archived"]:
                raise ValueError("Choose an active contact you can access.")
        _link(conn, chat_id, contact_id or None)
    return list_subscribers(clients)


def bot_username():
    """The bot's username for t.me links, asked from Telegram when it is not known yet."""
    token = telegram.current_token()
    if not token:
        raise ValueError("Save and verify the Telegram bot token in Settings first.")
    with get_connection() as conn:
        state = _state(conn)
    if state["bot_id"] != _bot_id(token) or not state["bot_username"]:
        try:
            _identify(token)
        except telegram.TelegramError as error:
            raise ValueError(ERROR_MESSAGES.get(error.kind, ERROR_MESSAGES["unavailable"])) from None
        with get_connection() as conn:
            state = _state(conn)
    if state["bot_id"] != _bot_id(token) or not state["bot_username"]:
        raise ValueError("Give the Telegram bot a username in BotFather, then try again.")
    return state["bot_username"]


def invite_link(payload, clients):
    contact_id = payload.get("contactId")
    if not isinstance(contact_id, str):
        raise ValueError("Choose a contact to invite.")
    username = bot_username()
    with get_connection() as conn:
        contact = _visible_contacts(conn, clients).get(contact_id)
        if not contact or contact["archived"]:
            return None
        invite = _invite_token(conn, contact_id)
    return {"link": f"https://t.me/{username}?start={invite}", "botUsername": username, "contactName": contact["name"]}


def _invite_token(conn, contact_id):
    """The contact's unused invite token, or a new one. Each contact has at most one."""
    lock_writes(conn, "telegram_invites")
    row = conn.execute("SELECT token FROM telegram_invites WHERE contact_id = ?", (contact_id,)).fetchone()
    if row:
        return row["token"]
    invite = secrets.token_urlsafe(18)
    conn.execute(
        "INSERT INTO telegram_invites (token, contact_id, created_at) VALUES (?, ?, ?)",
        (invite, contact_id, _now()),
    )
    return invite


def booking_link(contact_id):
    """A Start link for someone who just booked a consultation, so updates can reach them on Telegram.

    The public booking form never waits on Telegram: it uses the bot name the worker already
    knows, and gives no link ('') when the bot is not set up or its name is not known yet.
    """
    token = telegram.current_token()
    if not token:
        return ""
    with get_connection() as conn:
        state = _state(conn)
        username = state["bot_username"] if state and state["bot_id"] == _bot_id(token) else ""
        if not username or not _contact_exists(conn, contact_id):
            return ""
        invite = _invite_token(conn, contact_id)
    return f"https://t.me/{username}?start={invite}"
