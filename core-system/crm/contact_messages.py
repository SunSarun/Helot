"""One-to-one email and subscriber Telegram delivery from Contacts."""

from datetime import datetime, timezone
import re
from uuid import uuid4

from . import campaigns, stalwart_settings, telegram, telegram_bot
from .database import get_connection

UNCERTAIN = "Delivery could not be confirmed. Check with the recipient before sending another message."
NOT_SUBSCRIBED = "This contact must start the Telegram bot and be linked to their contact before you can send a message."
MAIL_NOT_READY = "The email server is not ready. Ask an administrator to configure email sending."
REQUEST_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{15,79}")


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _contact(conn, contact_id, clients):
    contact = next((item for item in campaigns._contacts(conn, clients) if item["id"] == contact_id), None)
    if not contact or not conn.execute("SELECT 1 FROM clients WHERE id = ? AND deleted_at IS NULL", (contact["clientId"],)).fetchone():
        return None
    return contact


def linked_subscriber(conn, contact_id):
    """The active Telegram chat linked to a contact, if any."""
    return conn.execute("""
        SELECT chat_id, username FROM telegram_subscribers
        WHERE contact_id = ? AND status = 'Active' ORDER BY updated_at DESC, chat_id LIMIT 1
    """, (contact_id,)).fetchone()


def _result(row):
    # The browser sees the contact, never the bot token or private Telegram chat ID.
    return {"id": row["id"], "channel": row["channel"], "status": row["status"],
            "recipient": row["destination"] if row["channel"] == "Email" else row["contact_name"],
            "error": row["error"], "createdAt": row["created_at"]}


def options(contact_id, clients):
    with get_connection(snapshot=True) as conn:
        contact = _contact(conn, contact_id, clients)
        if not contact:
            return None
        subscriber = linked_subscriber(conn, contact_id)
    mail_ready = False
    sender = ""
    try:
        config = stalwart_settings.sending_config()
        mail_ready, sender = True, config["sender"]
    except ValueError:
        pass
    email = contact["email"].strip()
    valid_email = len(email) <= 254 and stalwart_settings.EMAIL.fullmatch(email) is not None
    bot_ready = bool(telegram.current_token())
    archived = contact["archived"]
    archive_error = "Restore this contact before sending a message."
    return {"contactName": contact["name"], "channels": {
        "Email": {"ready": bool(valid_email and mail_ready and not archived), "recipient": email, "sender": sender,
                  "reason": archive_error if archived else "This contact has no valid email address." if not valid_email else "" if mail_ready else MAIL_NOT_READY},
        "Telegram": {"ready": bool(subscriber and bot_ready and not archived),
                     "recipient": f"@{subscriber['username']}" if subscriber and subscriber["username"] else contact["name"],
                     "reason": archive_error if archived else NOT_SUBSCRIBED if not subscriber else "" if bot_ready else "The Telegram bot is not configured. Ask an administrator to update Telegram settings."},
    }}


def status(contact_id, request_id, user, clients):
    with get_connection(snapshot=True) as conn:
        if not _contact(conn, contact_id, clients):
            return None
        row = conn.execute("SELECT * FROM contact_messages WHERE contact_id = ? AND sender_id = ? AND request_id = ?", (contact_id, user["id"], request_id)).fetchone()
        return _result(row) if row else None


def validate(payload):
    """Check a composer request. Returns (channel, request_id, subject, text); the subject is '' for Telegram."""
    channel = payload.get("channel")
    request_id = payload.get("requestId")
    subject, text = payload.get("subject", ""), payload.get("message")
    if channel not in ("Email", "Telegram"):
        raise ValueError("Choose Email or Telegram to send a message.")
    if not isinstance(request_id, str) or not REQUEST_ID.fullmatch(request_id):
        raise ValueError("The send request is invalid. Reopen the message composer.")
    if not isinstance(text, str) or not text.strip() or len(text) > 10000 or "\x00" in text:
        raise ValueError("Enter a message of up to 10,000 characters.")
    text = text.strip()
    if channel == "Telegram" and len(text.encode("utf-16-le")) // 2 > 4000:
        raise ValueError("Keep Telegram messages to 4,000 characters or fewer.")
    if not isinstance(subject, str) or len(subject.strip()) > 160 or any(ord(c) < 32 or ord(c) == 127 for c in subject):
        raise ValueError("Enter an email subject of up to 160 characters on one line.")
    subject = subject.strip() if channel == "Email" else ""
    if channel == "Email" and not subject:
        raise ValueError("Enter an email subject.")
    return channel, request_id, subject, text


def deliver(channel, destination, subject, text, config=None, token=None, blocked=NOT_SUBSCRIBED):
    """Send one claimed message. Call only after the Sending claim is committed.

    Returns (status, error): Sent; Failed when the provider definitely refused it; or Unknown
    when it may have gone out, so it must not be sent again automatically. `blocked` explains
    a Telegram chat that stopped or blocked the bot.
    """
    outcome, error = "Unknown", UNCERTAIN
    try:
        if channel == "Email":
            with stalwart_settings.sender(config) as send_mail:
                if send_mail(destination, subject, text) == "sent":
                    outcome, error = "Sent", ""
        else:
            delivered = telegram.call(token, "sendMessage", {"chat_id": destination, "text": text})
            if isinstance(delivered, dict) and type(delivered.get("message_id")) is int:
                outcome, error = "Sent", ""
    except stalwart_settings.SendRefused as exc:
        outcome, error = "Failed", str(exc)
    except telegram.TelegramError as exc:
        if exc.kind != "unavailable":
            outcome = "Failed"
            error = {"blocked": blocked,
                     "unauthorized": "The Telegram bot token was rejected. Ask an administrator to update Telegram settings.",
                     "rate_limited": "Telegram is rate limited. Wait before trying again."}.get(exc.kind, "Telegram rejected this message. Check the recipient and try again.")
        if exc.kind == "blocked":
            telegram_bot.mark_stopped(destination)
    except Exception:
        # Provider details can contain credentials. Keep the durable claim and give a safe result.
        pass
    return outcome, error


def send(contact_id, payload, user, clients):
    channel, request_id, subject, text = validate(payload)
    config = token = None

    with get_connection() as conn:
        contact = _contact(conn, contact_id, clients)
        if not contact:
            return None
        existing = conn.execute("SELECT * FROM contact_messages WHERE sender_id = ? AND request_id = ?", (user["id"], request_id)).fetchone()
        if existing:
            return _replay(existing, contact_id, channel, subject, text)
        if contact["archived"]:
            raise ValueError("Restore this contact before sending a message.")
        if channel == "Email":
            destination = contact["email"].strip()
            if len(destination) > 254 or not stalwart_settings.EMAIL.fullmatch(destination):
                raise ValueError("This contact has no valid email address.")
            try:
                config = stalwart_settings.sending_config()
            except ValueError:
                raise ValueError(MAIL_NOT_READY) from None
        else:
            subscriber = linked_subscriber(conn, contact_id)
            if not subscriber:
                raise ValueError(NOT_SUBSCRIBED)
            destination = subscriber["chat_id"]
            token = telegram.current_token()
            if not token:
                raise ValueError("The Telegram bot is not configured. Ask an administrator to update Telegram settings.")
        stamp = _now()
        row = conn.execute("""
            INSERT INTO contact_messages (id, sender_id, request_id, contact_id, client_id, contact_name,
                channel, destination, subject, body, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Sending', ?, ?)
            ON CONFLICT (sender_id, request_id) DO NOTHING RETURNING *
        """, (f"OUT-{uuid4().hex}", user["id"], request_id, contact_id, contact["clientId"], contact["name"], channel, destination, subject, text, stamp, stamp)).fetchone()
        if not row:
            existing = conn.execute("SELECT * FROM contact_messages WHERE sender_id = ? AND request_id = ?", (user["id"], request_id)).fetchone()
            return _replay(existing, contact_id, channel, subject, text)
    # The Sending claim is committed before any external side effect.
    outcome, error = deliver(channel, destination, subject, text, config, token)
    with get_connection() as conn:
        saved = conn.execute("UPDATE contact_messages SET status = ?, error = ?, updated_at = ? WHERE id = ? RETURNING *", (outcome, error, _now(), row["id"])).fetchone()
        if outcome == "Sent":
            from .repository import _record_activity
            _record_activity(conn, user["name"], f"sent a direct {channel.lower()} message", contact["clientName"], contact["clientId"])
        return _result(saved)


def _replay(row, contact_id, channel, subject, text):
    if (row["contact_id"], row["channel"], row["subject"], row["body"]) != (contact_id, channel, subject, text):
        raise ValueError("This send request was already used for a different message.")
    return _result(row)
