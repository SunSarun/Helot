"""Updates for the person who booked a consultation.

Email goes to the address on the booking, through the Stalwart mailbox server. Telegram goes to
the chat linked to the booking's contact (the lead client's primary contact), for example after
the person opened the "Get updates on Telegram" link shown when they booked. Each send is claimed
in reservation_messages before anything leaves, so a repeated request never sends twice, and it
stays on record with its result. Delivery itself is shared with Contacts (contact_messages).
"""

from datetime import datetime, timezone
from uuid import uuid4

from . import contact_messages, stalwart_settings, telegram, telegram_bot
from .database import get_connection

NOT_LINKED = "This person is not connected to your Telegram bot yet. Copy the Telegram link and send it to them."
BOT_MISSING = "The Telegram bot is not configured. Ask an administrator to update Telegram settings."
BAD_EMAIL = "This booking has no valid email address."
BLOCKED = "This person stopped or blocked your Telegram bot. Send the update by email instead."
CHANNEL_WORDS = {"Email": "email", "Telegram": "Telegram"}
HISTORY_LIMIT = 50


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _booking(conn, reservation_id):
    return conn.execute(
        "SELECT id, full_name, email, company_name, client_id FROM reservations WHERE id = ?", (reservation_id,),
    ).fetchone()


def _contact_id(booking):
    return f"primary-{booking['client_id']}" if booking["client_id"] else ""


def _has_contact(conn, booking):
    """The booking's contact exists while its client record does (deleted clients are hidden)."""
    return bool(booking["client_id"]) and conn.execute(
        "SELECT 1 FROM company_contacts WHERE id = ? AND archived = 0", (_contact_id(booking),),
    ).fetchone() is not None


def _subscriber(conn, booking):
    return contact_messages.linked_subscriber(conn, _contact_id(booking)) if _has_contact(conn, booking) else None


def _recipient(booking, subscriber):
    return f"@{subscriber['username']}" if subscriber["username"] else booking["full_name"]


def _valid_email(address):
    return len(address) <= 254 and stalwart_settings.EMAIL.fullmatch(address) is not None


def _result(row):
    # Staff see who it went to, never the Telegram chat ID or the bot token.
    return {
        "id": row["id"], "channel": row["channel"], "status": row["status"], "recipient": row["recipient"],
        "subject": row["subject"], "message": row["body"], "error": row["error"],
        "sentBy": row["sender_name"], "createdAt": row["created_at"],
    }


def options(reservation_id):
    """Which channels can reach the person now, and the updates already sent (newest first)."""
    with get_connection(snapshot=True) as conn:
        booking = _booking(conn, reservation_id)
        if not booking:
            return None
        has_contact = _has_contact(conn, booking)
        subscriber = _subscriber(conn, booking)
        history = [_result(row) for row in conn.execute(
            "SELECT * FROM reservation_messages WHERE reservation_id = ? ORDER BY created_seq DESC LIMIT ?",
            (reservation_id, HISTORY_LIMIT),
        )]
    mail_ready, sender = False, ""
    try:
        sender = stalwart_settings.sending_config()["sender"]
        mail_ready = True
    except ValueError:
        pass
    email = booking["email"].strip()
    valid_email = _valid_email(email)
    bot_ready = bool(telegram.current_token())
    return {
        "channels": {
            # `settings` says the fix is in Settings (an administrator's job), not with this person.
            "Email": {
                "ready": valid_email and mail_ready, "recipient": email, "sender": sender,
                "reason": BAD_EMAIL if not valid_email else "" if mail_ready else contact_messages.MAIL_NOT_READY,
                "settings": valid_email and not mail_ready,
            },
            "Telegram": {
                "ready": bool(subscriber and bot_ready), "linked": bool(subscriber),
                "recipient": _recipient(booking, subscriber) if subscriber else booking["full_name"],
                "reason": BOT_MISSING if not bot_ready else "" if subscriber else NOT_LINKED,
                "settings": not bot_ready,
            },
        },
        "canInvite": bool(bot_ready and has_contact and not subscriber),
        "messages": history,
    }


def status(reservation_id, request_id, user):
    with get_connection(snapshot=True) as conn:
        if not _booking(conn, reservation_id):
            return None
        row = conn.execute(
            "SELECT * FROM reservation_messages WHERE reservation_id = ? AND sender_id = ? AND request_id = ?",
            (reservation_id, user["id"], request_id),
        ).fetchone()
        return _result(row) if row else None


def send(reservation_id, payload, user):
    channel, request_id, subject, text = contact_messages.validate(payload)
    config = token = None
    with get_connection() as conn:
        booking = _booking(conn, reservation_id)
        if not booking:
            return None
        existing = conn.execute(
            "SELECT * FROM reservation_messages WHERE sender_id = ? AND request_id = ?", (user["id"], request_id),
        ).fetchone()
        if existing:
            return _replay(existing, reservation_id, channel, subject, text)
        if channel == "Email":
            destination = recipient = booking["email"].strip()
            if not _valid_email(destination):
                raise ValueError(BAD_EMAIL)
            try:
                config = stalwart_settings.sending_config()
            except ValueError:
                raise ValueError(contact_messages.MAIL_NOT_READY) from None
        else:
            token = telegram.current_token()
            if not token:
                raise ValueError(BOT_MISSING)
            subscriber = _subscriber(conn, booking)
            if not subscriber:
                raise ValueError(NOT_LINKED)
            destination, recipient = subscriber["chat_id"], _recipient(booking, subscriber)
        stamp = _now()
        row = conn.execute("""
            INSERT INTO reservation_messages (id, reservation_id, sender_id, sender_name, request_id, channel,
                destination, recipient, subject, body, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Sending', ?, ?)
            ON CONFLICT (sender_id, request_id) DO NOTHING RETURNING *
        """, (f"CMSG-{uuid4().hex}", reservation_id, user["id"], user["name"], request_id, channel,
              destination, recipient, subject, text, stamp, stamp)).fetchone()
        if not row:
            existing = conn.execute(
                "SELECT * FROM reservation_messages WHERE sender_id = ? AND request_id = ?", (user["id"], request_id),
            ).fetchone()
            return _replay(existing, reservation_id, channel, subject, text)
    # The Sending claim is committed before anything leaves.
    outcome, error = contact_messages.deliver(channel, destination, subject, text, config, token, blocked=BLOCKED)
    with get_connection() as conn:
        saved = conn.execute(
            "UPDATE reservation_messages SET status = ?, error = ?, updated_at = ? WHERE id = ? RETURNING *",
            (outcome, error, _now(), row["id"]),
        ).fetchone()
        if outcome == "Sent":
            from .repository import _record_activity
            _record_activity(conn, user["name"], f"sent a consultation update by {CHANNEL_WORDS[channel]}",
                             booking["company_name"], booking["client_id"])
        return _result(saved)


def _replay(row, reservation_id, channel, subject, text):
    if (row["reservation_id"], row["channel"], row["subject"], row["body"]) != (reservation_id, channel, subject, text):
        raise ValueError("This send request was already used for a different message.")
    return _result(row)


def invite_link(reservation_id, clients):
    """A one-time Start link that connects the person's Telegram chat to the booking's contact."""
    with get_connection(snapshot=True) as conn:
        booking = _booking(conn, reservation_id)
    if not booking or not booking["client_id"]:
        return None
    return telegram_bot.invite_link({"contactId": _contact_id(booking)}, clients)
