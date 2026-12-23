"""Conversations between the configured Telegram bot and the people who started it.

``telegram_chat_messages`` keeps what passes through the bot: what the person sends, staff replies, the
bot's own replies, campaigns, and notifications to a client's portal account. ``kind`` says which. The
rows 'start', 'stopped' and 'blocked' mark where a conversation began and ended. Messages sent from
Contacts and Consultations stay in their own tables and are read into the conversation (``HISTORY``).

Telegram gives a bot no way to read a chat's past, so nothing from before the CRM recorded it can appear.
"""

from datetime import datetime
from uuid import uuid4

from . import contact_messages, telegram, telegram_alerts, telegram_bot
from .database import get_connection

PAGE = 200
MARKS = ["start", "stopped", "blocked"]
# Sent by the CRM itself. The conversation list shows and sorts by what people wrote instead.
AUTOMATIC = ["bot", "campaign", "notification", "bill"]
# What the Bot API calls an attachment, and the kind it is stored as. An animation also carries a "document".
ATTACHMENTS = {
    "photo": "photo", "animation": "video", "video": "video", "video_note": "video", "voice": "voice", "audio": "audio",
    "document": "file", "sticker": "sticker", "venue": "location", "location": "location", "contact": "contact",
    "poll": "other", "dice": "other", "game": "other", "story": "other", "checklist": "other", "paid_media": "other",
}

HISTORY = """
    SELECT m.chat_id, m.client_id, 'm' || lpad(m.id::text, 20, '0') COLLATE "C" AS key, m.kind, m.body, m.sender_name,
           m.status, m.error, m.created_at AS at
    FROM telegram_chat_messages m WHERE m.bot_id = ?
    UNION ALL
    SELECT o.destination, o.client_id, 'c' || o.id, 'text', o.body, COALESCE(u.name, ''), o.status, o.error, o.created_at::timestamptz
    FROM contact_messages o LEFT JOIN users u ON u.id = o.sender_id WHERE o.channel = 'Telegram'
    UNION ALL
    SELECT r.destination, b.client_id, 'r' || r.id, 'consultation', r.body, r.sender_name, r.status, r.error, r.created_at::timestamptz
    FROM reservation_messages r JOIN reservations b ON b.id = r.reservation_id WHERE r.channel = 'Telegram'
"""

# The CRM account that uses this chat, through notifications or the Mini App. A staff account comes first.
ACCOUNT = """
    LEFT JOIN LATERAL (
        SELECT u.name, u.role, p.company_name FROM users u
        LEFT JOIN portal_memberships m ON m.user_id = u.id
        LEFT JOIN clients p ON p.id = m.client_id AND p.deleted_at IS NULL
        WHERE u.deleted_at IS NULL AND u.id IN (
            SELECT a.user_id FROM telegram_alerts a WHERE a.chat_id = s.chat_id
            UNION ALL SELECT l.user_id FROM telegram_app_links l WHERE l.telegram_user_id::text = s.chat_id)
        ORDER BY u.role = 'User', u.id LIMIT 1
    ) account ON TRUE
"""


def record(conn, chat_id, kind, body="", *, status="Received", sender="", at=None, request_id=""):
    """Add a row to a subscriber's conversation. Returns it, or None for other chats and repeated updates.

    `at` is Telegram's own time (Unix seconds) and `request_id` the update's ID, when there is one.
    """
    return conn.execute("""
        INSERT INTO telegram_chat_messages (bot_id, chat_id, client_id, request_id, kind, body, sender_name, status, created_at)
        SELECT b.bot_id, s.chat_id, c.client_id, ?, ?, ?, ?, ?, COALESCE(to_timestamp(?), now())
        FROM telegram_subscribers s CROSS JOIN telegram_bot_state b
        LEFT JOIN company_contacts c ON c.id = s.contact_id
        WHERE s.chat_id = ? AND b.singleton
        ON CONFLICT DO NOTHING RETURNING *
    """, (request_id or f"bot-{uuid4().hex}", kind, body, sender, status, at if type(at) is int else None, chat_id)).fetchone()


def mark_starts(conn):
    """One-time step: chats from before starts were recorded began when the person pressed Start."""
    conn.execute("""
        INSERT INTO telegram_chat_messages (bot_id, chat_id, client_id, request_id, kind, body, status, created_at)
        SELECT b.bot_id, s.chat_id, c.client_id, 'first-start-' || s.chat_id, 'start', '', 'Received',
               LEAST(s.started_at::timestamptz, (SELECT min(m.created_at) - interval '1 second' FROM telegram_chat_messages m
                                                 WHERE m.bot_id = b.bot_id AND m.chat_id = s.chat_id))
        FROM telegram_subscribers s CROSS JOIN telegram_bot_state b
        LEFT JOIN company_contacts c ON c.id = s.contact_id
        WHERE b.singleton AND b.bot_id <> ''
        ON CONFLICT DO NOTHING
    """)


def receive(conn, chat_id, message, update_id):
    """Store what a subscriber sent, once, in the same transaction as the bot's polling offset."""
    text = message.get("text") or message.get("caption")
    text = text if isinstance(text, str) else ""
    attachment = next((field for field in ATTACHMENTS if message.get(field)), "")
    kind = ATTACHMENTS.get(attachment, "text")
    if type(update_id) is not int or (kind == "text" and not text.strip()):
        return
    if not text and attachment in ("document", "sticker"):
        # A file without a caption shows its name, a sticker its emoji.
        details = message[attachment] if isinstance(message[attachment], dict) else {}
        label = details.get("file_name" if attachment == "document" else "emoji")
        text = label[:255] if isinstance(label, str) else ""
    stored = record(conn, chat_id, kind, text, at=message.get("date"), request_id=str(update_id))
    if stored:
        sender = conn.execute("""
            SELECT s.chat_id, s.display_name, s.username, c.name, account.name AS account_name
            FROM telegram_subscribers s LEFT JOIN company_contacts c ON c.id = s.contact_id
            """ + ACCOUNT + """ WHERE s.chat_id = ?
        """, (chat_id,)).fetchone()
        telegram_alerts.staff(conn, "communicationsManage", stored["client_id"], "telegram_message", f"/communications?view=telegram&chat={chat_id}",
                              topic=f"telegram:{chat_id}", skip_chat=chat_id, name=_name(sender))


def _subscribers(conn, clients, chat_id=None):
    # None grants access to unmatched subscribers for managers. An empty client list grants none.
    return conn.execute(f"""
        SELECT s.chat_id, s.display_name, s.username, s.status, s.contact_id, s.started_at,
               COALESCE(NULLIF(c.phone, ''), s.phone) AS phone, c.name, c.client_id, c.archived, c.job_title, c.email, c.is_primary,
               company.company_name, company.assigned_manager,
               account.name AS account_name, account.role AS account_role, account.company_name AS account_company
        FROM telegram_subscribers s
        LEFT JOIN company_contacts c ON c.id = s.contact_id
        LEFT JOIN clients company ON company.id = c.client_id
        {ACCOUNT}
        WHERE (?::text IS NULL OR s.chat_id = ?)
          AND (s.contact_id IS NULL OR c.id IS NOT NULL)
          AND (? OR (c.client_id = ANY(?) AND c.archived = 0))
        ORDER BY s.updated_at DESC, s.chat_id
    """, (chat_id, chat_id, clients is None, clients or [])).fetchall()


# What a person sent that this reader has not seen, and nobody has answered since. An old one stops counting.
UNREAD = """
    SELECT m.chat_id, count(*) AS total, max(m.created_at) AS at
    FROM telegram_chat_messages m
    JOIN telegram_bot_state b ON b.singleton AND b.bot_id = m.bot_id
    JOIN telegram_subscribers s ON s.chat_id = m.chat_id
    LEFT JOIN company_contacts c ON c.id = s.contact_id
    LEFT JOIN telegram_chat_reads r ON r.chat_id = m.chat_id AND r.user_id = ?
    WHERE m.chat_id = ANY(?) AND m.status = 'Received' AND m.kind <> ALL(?) AND (? OR m.client_id = c.client_id)
      AND m.id > COALESCE(r.message_id, 0) AND m.created_at > now() - interval '30 days'
      AND NOT EXISTS (SELECT 1 FROM telegram_chat_messages o WHERE o.bot_id = m.bot_id AND o.chat_id = m.chat_id
                      AND o.kind = 'text' AND o.status IN ('Sent', 'Sending', 'Unknown') AND o.id > m.id)
      AND NOT EXISTS (SELECT 1 FROM contact_messages o WHERE o.channel = 'Telegram' AND o.destination = m.chat_id
                      AND o.status IN ('Sent', 'Sending', 'Unknown') AND o.created_at::timestamptz > m.created_at)
    GROUP BY m.chat_id
"""


def _unread(conn, user_id, clients, chat_ids):
    return {row["chat_id"]: row for row in conn.execute(UNREAD, (user_id, chat_ids, MARKS, clients is None))} if chat_ids else {}


def unread(user_id, clients):
    """New messages for this person's bell, newest first: from the clients they work with, or everyone's for
    Managers and Administrators. Empty for people who switched message notifications off."""
    with get_connection(snapshot=True) as conn:
        if not telegram_alerts.wants_messages(conn, user_id):
            return []
        own = conn.execute("SELECT chat_id FROM telegram_alerts WHERE user_id = ?", (user_id,)).fetchone()
        chats = {row["chat_id"]: row for row in _subscribers(conn, clients) if not own or row["chat_id"] != own["chat_id"]}
        waiting = _unread(conn, user_id, clients, list(chats))
    return [{"id": chat_id, "name": _name(chats[chat_id]), "company": _company(chats[chat_id]), **_who(chats[chat_id]),
             "count": row["total"], "at": row["at"].isoformat()}
            for chat_id, row in sorted(waiting.items(), key=lambda item: item[1]["at"], reverse=True)]


def _mark_read(user_id, chat_id):
    """The person has the conversation open, so nothing in it is news to them here or on Telegram."""
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO telegram_chat_reads (user_id, chat_id, message_id)
            SELECT ?, chat_id, max(id) FROM telegram_chat_messages WHERE chat_id = ? GROUP BY chat_id
            ON CONFLICT (user_id, chat_id) DO UPDATE SET message_id = GREATEST(telegram_chat_reads.message_id, excluded.message_id)
        """, (user_id, chat_id))
    telegram_alerts.seen(user_id, f"telegram:{chat_id}")


def _name(row):
    return row["name"] or row["account_name"] or row["display_name"] or row["username"] or row["chat_id"]


def _company(row):
    return row["company_name"] or row["account_company"] or ""


def _who(row):
    """Who this is to the office. A linked contact is a client, even when the same person has a staff account."""
    role = row["account_role"] or ""
    who = "client" if row["contact_id"] or role == "User" else "staff" if role else "unknown"
    return {"who": who, "role": role if who == "staff" else ""}


def _message(row):
    return {"id": row.get("key") or f"m{row['id']:020d}", "kind": row["kind"], "text": row["body"], "sender": row["sender_name"],
            "status": row["status"], "error": row["error"], "at": (row.get("at") or row["created_at"]).isoformat()}


def _cursor(before):
    """The oldest message already shown, as "<time>|<id>" from an earlier answer."""
    at, _, key = before.partition("|")
    try:
        at = datetime.fromisoformat(at)
    except ValueError:
        at = None
    if not at or at.tzinfo is None or not key or len(key) > 120:
        raise ValueError("Invalid history cursor.")
    return at, key


def _page(conn, bot_id, chat, everyone, bills, before):
    """Up to PAGE messages of one conversation, oldest first, and the cursor for the ones before them ('' at the start)."""
    at, key = _cursor(before) if before else (None, None)
    rows = conn.execute(f"""
        SELECT * FROM ({HISTORY}) h
        WHERE h.chat_id = ? AND (? OR h.kind <> 'bill') AND (?::timestamptz IS NULL OR (h.at, h.key) < (?, ?))
          AND (? OR h.client_id = ? OR (h.client_id IS NULL AND h.kind = ANY(?)))
        ORDER BY h.at DESC, h.key DESC LIMIT ?
    """, (bot_id, chat["chat_id"], bills, at, at, key, everyone, chat["client_id"], MARKS, PAGE + 1)).fetchall()
    more, rows = len(rows) > PAGE, rows[:PAGE]
    return [_message(row) for row in reversed(rows)], f"{rows[-1]['at'].isoformat()}|{rows[-1]['key']}" if more else ""


def inbox(clients, selected, *, user_id, bills=False, before="", reading=False):
    """The conversations this person may see and, when one is selected, a page of it.

    `clients` limits an Agent to their companies: they see only messages recorded for the subscriber's
    current company. `bills` includes notifications about invoices and payments. `reading` says the
    selected conversation is on screen, which marks it read.
    """
    everyone = clients is None
    with get_connection(snapshot=True) as conn:
        status = telegram_bot.status(conn)
        bot_id = telegram_bot._state(conn)["bot_id"]
        subscribers = _subscribers(conn, clients)
        by_id = {row["chat_id"]: row for row in subscribers}
        if selected and selected not in by_id:
            return None
        messages, earlier = _page(conn, bot_id, by_id[selected], everyone, bills, before) if selected else ([], "")
        if before:
            return {"messages": messages, "nextBefore": earlier}
        waiting = _unread(conn, user_id, clients, list(by_id))
        notified = bool(selected) and telegram_alerts.waiting(conn, user_id, f"telegram:{selected}")
        last = {row["chat_id"]: row for row in conn.execute(f"""
            SELECT DISTINCT ON (h.chat_id) h.* FROM ({HISTORY}) h
            JOIN telegram_subscribers s ON s.chat_id = h.chat_id
            LEFT JOIN company_contacts c ON c.id = s.contact_id
            WHERE h.chat_id = ANY(?) AND h.kind <> ALL(?)
              AND (? OR h.client_id = c.client_id OR (h.client_id IS NULL AND h.kind = ANY(?)))
            ORDER BY h.chat_id, h.at DESC, h.key DESC
        """, (bot_id, list(by_id), AUTOMATIC, everyone, MARKS))}
        # Only a chat that is stopped now has ended. A person can start again.
        ended = {row["chat_id"]: row["at"].isoformat() for row in conn.execute("""
            SELECT chat_id, max(created_at) AS at FROM telegram_chat_messages
            WHERE bot_id = ? AND chat_id = ANY(?) AND kind IN ('stopped', 'blocked') GROUP BY chat_id
        """, (bot_id, [row["chat_id"] for row in subscribers if row["status"] == "Stopped"]))}
        threads = []
        for row in subscribers:
            latest = last.get(row["chat_id"])
            threads.append({
                "id": row["chat_id"], "name": _name(row),
                "company": _company(row), "username": row["username"], **_who(row),
                "clientId": row["client_id"] or "", "agent": row["assigned_manager"] or "", "jobTitle": row["job_title"] or "",
                "primary": bool(row["is_primary"]), "phone": row["phone"], "email": row["email"] or "",
                "telegramName": row["display_name"],
                "active": row["status"] == "Active" and not row["archived"],
                "contactId": row["contact_id"], "last": latest["body"][:100] if latest else "", "lastKind": latest["kind"] if latest else "",
                "lastAt": latest["at"].isoformat() if latest else "", "lastSender": latest["sender_name"] if latest else "",
                "lastIncoming": bool(latest) and latest["status"] == "Received" and latest["kind"] not in MARKS,
                "startedAt": row["started_at"], "endedAt": ended.get(row["chat_id"], ""),
                "unread": waiting[row["chat_id"]]["total"] if row["chat_id"] in waiting else 0,
            })
        # Newest first. The sort is stable, so chats with no messages keep the order above.
        threads.sort(key=lambda item: last[item["id"]]["at"].timestamp() if item["id"] in last else 0, reverse=True)
    if reading and selected and (selected in waiting or notified):
        _mark_read(user_id, selected)
    return {"threads": threads, "messages": messages, "nextBefore": earlier, "configured": status["tokenConfigured"],
            "listening": status["listening"], "bot": status["botUsername"], "botId": bot_id}


def send(clients, chat_id, user, payload):
    _, request_id, _, text = contact_messages.validate({**payload, "channel": "Telegram", "subject": ""})
    token = telegram.current_token()
    if not token:
        raise ValueError("The Telegram bot is not configured. Ask an administrator to update Telegram settings.")
    bot_id = telegram_bot._bot_id(token)
    with get_connection() as conn:
        conn.execute("SELECT chat_id FROM telegram_subscribers WHERE chat_id = ? FOR UPDATE", (chat_id,))
        rows = _subscribers(conn, clients, chat_id)
        if not rows or rows[0]["contact_id"] != payload.get("contactId"):
            return None
        target = rows[0]
        if target["status"] != "Active" or target["archived"]:
            raise ValueError("This Telegram chat is inactive.")
        if bot_id != payload.get("botId") or bot_id != telegram_bot._state(conn)["bot_id"]:
            raise ValueError("Refresh the Telegram conversation before sending.")
        args = (bot_id, user["id"], request_id)
        row = conn.execute("""
            INSERT INTO telegram_chat_messages (bot_id, sender_id, request_id, chat_id, client_id, sender_name, body, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Sending') ON CONFLICT DO NOTHING RETURNING *
        """, (*args, chat_id, target["client_id"], user["name"], text)).fetchone()
        if not row:
            previous = conn.execute("""
                SELECT * FROM telegram_chat_messages WHERE bot_id = ? AND sender_id = ? AND request_id = ?
            """, args).fetchone()
            if (previous["chat_id"], previous["body"], previous["client_id"]) != (chat_id, text, target["client_id"]):
                raise ValueError("This send request was already used for a different message.")
            return _message(previous)
    outcome, error = contact_messages.deliver("Telegram", chat_id, "", text, token=token,
                                              blocked="This Telegram chat is inactive.")
    with get_connection() as conn:
        saved = conn.execute("UPDATE telegram_chat_messages SET status = ?, error = ? WHERE id = ? RETURNING *",
                             (outcome, error, row["id"])).fetchone()
        return _message(saved)
