"""Client contacts and manually tracked outreach campaigns."""

from contextlib import nullcontext
from datetime import date, datetime, timezone
import re
from unicodedata import decimal
from uuid import uuid4

from .database import get_connection, lock_writes
from .telegram import USERNAME_PATTERN


CHANNELS = {"Email", "Phone", "SMS", "Telegram"}
RECIPIENT_STATUSES = {"Pending", "Sent", "Skipped"}
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _field(payload, key, limit, default=""):
    value = payload.get(key, default)
    if not isinstance(value, str) or len(value.strip()) > limit:
        raise ValueError("Check the field lengths and try again.")
    return value.strip()


def _telegram_destination(phone, username=""):
    """Build a Telegram contact destination from a phone number or username."""
    number = re.sub(r"[\s().-]", "", phone)
    number = re.sub(r"\d", lambda digit: str(decimal(digit[0])), number)
    if number.startswith("00"):
        number = "+" + number[2:]
    elif re.fullmatch(r"0[1-9][0-9]{7,8}", number):
        # The CRM uses the Cambodian numbering plan for local numbers.
        number = "+855" + number[1:]
    if number.startswith("+855"):
        subscriber = number[4:].removeprefix("0")
        number = "+855" + subscriber if re.fullmatch(r"[1-9][0-9]{7,8}", subscriber) else ""
    if re.fullmatch(r"\+[1-9][0-9]{6,14}", number):
        return number
    return f"@{username}" if USERNAME_PATTERN.fullmatch(username) else ""


def _contact(row, client, include_notes):
    return {
        "id": row["id"],
        "clientId": client["id"],
        "clientName": client["companyName"],
        "name": row["name"],
        "jobTitle": row["job_title"],
        "email": row["email"],
        "phone": row["phone"],
        "telegramUsername": row["telegram_username"],
        "telegramChatId": row["telegram_chat_id"],
        "telegramDestination": _telegram_destination(row["phone"], row["telegram_username"]),
        "notes": row["notes"] if include_notes else "",
        "primary": bool(row.get("is_primary")),
        "portalUserId": row.get("portal_user_id"),
        "archived": bool(row["archived"]),
    }


def _contacts(conn, clients, include_notes=False):
    by_id = {client["id"]: client for client in clients}
    if not by_id:
        return []
    connected = {
        row["contact_id"]
        for row in conn.execute("SELECT contact_id FROM telegram_subscribers WHERE status = 'Active' AND contact_id IS NOT NULL")
    }
    result = [
        _contact(row, by_id[row["client_id"]], include_notes)
        for row in conn.execute("SELECT * FROM company_contacts WHERE client_id = ANY(?)", (list(by_id),))
    ]
    for contact in result:
        contact["telegramConnected"] = contact["id"] in connected
    return sorted(result, key=lambda contact: (contact["name"].casefold(), contact["clientName"].casefold()))


def list_contacts(clients, include_notes):
    with get_connection() as conn:
        return _contacts(conn, clients, include_notes)


def save_contact(payload, clients, contact_id=None, connection=None):
    """Add or edit a contact. Inside a caller's transaction (`connection`), the caller holds the lock."""
    by_id = {client["id"]: client for client in clients}
    with (nullcontext(connection) if connection else get_connection()) as conn:
        if not connection:
            lock_writes(conn, "client_contacts")
        row = None
        if contact_id:
            row = conn.execute("SELECT * FROM client_contacts WHERE id = ? AND deleted_at IS NULL", (contact_id,)).fetchone()
            if not row or row["client_id"] not in by_id:
                return None
        client_id = row["client_id"] if row else _field(payload, "clientId", 128)
        client = by_id.get(client_id)
        if not client:
            return None

        if row and conn.execute("SELECT 1 FROM clients WHERE primary_contact_id = ?", (contact_id,)).fetchone():
            raise ValueError("Edit the primary contact in the company profile.")
        if row and "archived" in payload:
            if not isinstance(payload["archived"], bool):
                raise ValueError("Choose whether to archive the contact.")
            conn.execute("UPDATE client_contacts SET archived = ? WHERE id = ?", (int(payload["archived"]), contact_id))
        else:
            if row and row["archived"]:
                raise ValueError("Restore this contact before editing it.")
            name = _field(payload, "name", 160, row["name"] if row else "")
            title = _field(payload, "jobTitle", 160, row["job_title"] if row else "")
            email = _field(payload, "email", 254, row["email"] if row else "")
            phone = _field(payload, "phone", 80, row["phone"] if row else "")
            telegram_username = _field(payload, "telegramUsername", 33, row["telegram_username"] if row else "")
            if telegram_username:
                telegram_username = telegram_username.removeprefix("@")
                if not USERNAME_PATTERN.fullmatch(telegram_username):
                    raise ValueError("Enter a valid Telegram username.")
            telegram_chat_id = _field(payload, "telegramChatId", 21, row["telegram_chat_id"] if row else "")
            if telegram_chat_id and not re.fullmatch(r"-?[0-9]{1,20}", telegram_chat_id):
                raise ValueError("Enter a valid Telegram chat ID.")
            notes = _field(payload, "notes", 2000, row["notes"] if row else "")
            if not name or not (email or phone or telegram_username):
                raise ValueError("Enter a contact name and an email address, phone number, or Telegram username.")
            if email and not EMAIL.fullmatch(email):
                raise ValueError("Enter a valid email address.")
            fields = (name, title, email, phone, notes, telegram_username, telegram_chat_id)
            if row:
                conn.execute(
                    "UPDATE client_contacts SET name = ?, job_title = ?, email = ?, phone = ?, notes = ?, telegram_username = ?, telegram_chat_id = ? WHERE id = ?",
                    (*fields, contact_id),
                )
            else:
                contact_id = f"CT-{uuid4().hex}"
                conn.execute(
                    "INSERT INTO client_contacts (id, client_id, name, job_title, email, phone, notes, telegram_username, telegram_chat_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (contact_id, client_id, *fields),
                )
        saved = conn.execute("SELECT * FROM client_contacts WHERE id = ? AND deleted_at IS NULL", (contact_id,)).fetchone()
        return _contact(saved, client, True)


def _campaign(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "channel": row["channel"],
        "plannedOn": row["planned_on"],
        "message": row["message"],
        "status": row["status"],
        "archived": bool(row["archived"]),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _recipients(conn, campaign_id):
    return conn.execute(
        "SELECT * FROM campaign_recipients WHERE campaign_id = ? ORDER BY contact_name, contact_id",
        (campaign_id,),
    ).fetchall()


def _detail(conn, row):
    from .telegram_bot import chat_ids_for

    campaign = _campaign(row)
    recipients = _recipients(conn, row["id"])
    chats = chat_ids_for(conn, [recipient["contact_id"] for recipient in recipients]) if row["channel"] == "Telegram" else {}
    campaign["recipients"] = [
        {
            "contactId": recipient["contact_id"],
            "contactName": recipient["contact_name"],
            "clientName": recipient["client_name"],
            "destination": recipient["destination"],
            "telegramChatReady": recipient["contact_id"] in chats,
            "status": recipient["status"],
        }
        for recipient in recipients
    ]
    campaign["history"] = [
        {
            "id": event["id"],
            "action": event["action"],
            "actor": event["actor"],
            "detail": event["detail"],
            "createdAt": event["created_at"],
        }
        for event in conn.execute(
            "SELECT * FROM campaign_events WHERE campaign_id = ? ORDER BY id DESC",
            (row["id"],),
        )
    ]
    return campaign


def list_campaigns():
    with get_connection(snapshot=True) as conn:
        rows = conn.execute("""
            SELECT c.*, COALESCE(r.recipient_count, 0) AS recipient_count, COALESCE(r.sent_count, 0) AS sent_count
            FROM campaigns c
            LEFT JOIN (
                SELECT campaign_id, COUNT(*) AS recipient_count,
                       SUM(CASE WHEN status = 'Sent' THEN 1 ELSE 0 END) AS sent_count
                FROM campaign_recipients GROUP BY campaign_id
            ) r ON r.campaign_id = c.id
            WHERE c.deleted_at IS NULL
            ORDER BY c.updated_at DESC, c.id
        """)
        return [
            {**_campaign(row), "recipientCount": row["recipient_count"], "sentCount": row["sent_count"]}
            for row in rows
        ]


def get_campaign(campaign_id):
    with get_connection(snapshot=True) as conn:
        row = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
        return _detail(conn, row) if row else None


def send_telegram_campaign(campaign_id, actor):
    """Deliver the campaign message to every pending recipient who started the bot.

    Each delivery is committed on its own, so an interrupted send can be resumed
    without messaging anyone twice. Recipients who have not started the bot stay pending.
    """
    from . import telegram, telegram_bot, telegram_chat

    if not telegram.current_token():
        raise ValueError("Configure the Telegram bot in Settings before sending.")
    with get_connection() as conn:
        campaign = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
    if not campaign:
        return None
    # Pick up anyone who pressed /start moments ago.
    telegram_bot.sync_if_idle()
    with telegram_bot.campaign_send_lock(campaign_id) as acquired:
        if not acquired:
            raise ValueError("This campaign is already being sent. Wait for it to finish.")
        with get_connection() as conn:
            campaign = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
            if campaign["channel"] != "Telegram" or campaign["status"] != "In Progress" or campaign["archived"]:
                raise ValueError("Start an active Telegram campaign before sending.")
            if not campaign["message"].strip():
                raise ValueError("Add a message before sending this campaign.")
            recipients = conn.execute(
                "SELECT * FROM campaign_recipients WHERE campaign_id = ? AND status = 'Pending' ORDER BY contact_name, contact_id",
                (campaign_id,),
            ).fetchall()
            chats = telegram_bot.chat_ids_for(conn, [recipient["contact_id"] for recipient in recipients])

        sent = unavailable = failed = 0
        stopped_error = ""
        for recipient in recipients:
            chat_id = chats.get(recipient["contact_id"])
            if not chat_id:
                unavailable += 1
                continue
            try:
                result = telegram.send_message(chat_id, campaign["message"])
            except telegram.TelegramError:
                stopped_error = "Telegram did not accept the bot token. Save a new token in Settings."
                break
            if result == "sent":
                with get_connection() as conn:
                    conn.execute(
                        "UPDATE campaign_recipients SET status = 'Sent', telegram_chat_id = ? WHERE campaign_id = ? AND contact_id = ? AND status = 'Pending'",
                        (chat_id, campaign_id, recipient["contact_id"]),
                    )
                    _event(conn, campaign_id, "Sent", actor, _now(), recipient["contact_name"])
                    telegram_chat.record(conn, chat_id, "campaign", campaign["message"], sender=campaign["name"], status="Sent")
                sent += 1
            else:
                if result == "blocked":
                    telegram_bot.mark_stopped(chat_id)
                failed += 1

        with get_connection() as conn:
            timestamp = _now()
            if sent:
                conn.execute("UPDATE campaigns SET updated_at = ? WHERE id = ?", (timestamp, campaign_id))
            _event(conn, campaign_id, "Telegram send finished", actor, timestamp,
                   f"{sent} sent, {unavailable} not connected, {failed} failed")
            saved = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
            detail = _detail(conn, saved)
    if stopped_error:
        raise ValueError(stopped_error)
    return {"campaign": detail, "sent": sent, "unavailable": unavailable, "failed": failed}


def send_campaign(campaign_id, actor):
    """Send an In Progress campaign on its channel. Only Telegram and Email can be sent from the CRM."""
    with get_connection() as conn:
        campaign = conn.execute("SELECT channel FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
    if not campaign:
        return None
    if campaign["channel"] == "Telegram":
        return send_telegram_campaign(campaign_id, actor)
    if campaign["channel"] == "Email":
        return send_email_campaign(campaign_id, actor)
    raise ValueError("Only Telegram and Email campaigns can be sent from the CRM.")


def send_email_campaign(campaign_id, actor):
    """Email the campaign message to every pending recipient through the Stalwart mailbox server.

    Each recipient gets their own SMTP message, with the campaign name as the subject.
    Deliveries are committed one by one, so a repeated send never emails anyone twice.
    """
    from . import stalwart_settings, telegram_bot

    with get_connection() as conn:
        if not conn.execute("SELECT 1 FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone():
            return None
    config = stalwart_settings.sending_config()
    with telegram_bot.campaign_send_lock(campaign_id) as acquired:
        if not acquired:
            raise ValueError("This campaign is already being sent. Wait for it to finish.")
        with get_connection() as conn:
            campaign = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
            if campaign["channel"] != "Email" or campaign["status"] != "In Progress" or campaign["archived"]:
                raise ValueError("Start an active Email campaign before sending.")
            if not campaign["message"].strip():
                raise ValueError("Add a message before sending this campaign.")
            recipients = conn.execute(
                "SELECT * FROM campaign_recipients WHERE campaign_id = ? AND status = 'Pending' ORDER BY contact_name, contact_id",
                (campaign_id,),
            ).fetchall()

        sent = failed = 0
        stopped_error = ""
        subject = " ".join(campaign["name"].split())
        with stalwart_settings.sender(config) as deliver:
            for recipient in recipients:
                address = recipient["destination"].strip()
                if not stalwart_settings.EMAIL.fullmatch(address) or len(address) > 254:
                    failed += 1
                    continue
                try:
                    result = deliver(address, subject, campaign["message"])
                except stalwart_settings.SendRefused as exc:
                    stopped_error = str(exc)
                    break
                if result != "sent":
                    failed += 1
                    continue
                with get_connection() as conn:
                    conn.execute(
                        "UPDATE campaign_recipients SET status = 'Sent' WHERE campaign_id = ? AND contact_id = ? AND status = 'Pending'",
                        (campaign_id, recipient["contact_id"]),
                    )
                    _event(conn, campaign_id, "Sent", actor, _now(), recipient["contact_name"])
                sent += 1

        with get_connection() as conn:
            timestamp = _now()
            if sent:
                conn.execute("UPDATE campaigns SET updated_at = ? WHERE id = ?", (timestamp, campaign_id))
            _event(conn, campaign_id, "Email send finished", actor, timestamp,
                   f"{sent} sent, {failed} failed via Stalwart")
            saved = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
            detail = _detail(conn, saved)
    if stopped_error:
        raise ValueError(stopped_error)
    return {"campaign": detail, "sent": sent, "unavailable": 0, "failed": failed}


def _replace_audience(conn, campaign_id, clients, channel, contact_ids):
    if not isinstance(contact_ids, list) or not all(isinstance(item, str) for item in contact_ids):
        raise ValueError("Select valid campaign contacts.")
    contacts = {contact["id"]: contact for contact in _contacts(conn, clients)}
    seen = set()
    recipients = []
    for contact_id in dict.fromkeys(contact_ids):
        contact = contacts.get(contact_id)
        if not contact or contact["archived"]:
            raise ValueError("Remove archived or unavailable campaign contacts.")
        if channel == "Telegram":
            # Any contact can be invited to start the bot, so a phone number or username is optional.
            destination = contact["telegramDestination"] or ("Telegram bot" if contact["telegramConnected"] else "")
            normalized = destination.casefold() if contact["telegramDestination"] else f"contact:{contact_id}"
        else:
            destination = contact["email"] if channel == "Email" else contact["phone"]
            normalized = destination.casefold() if channel == "Email" else re.sub(r"\D", "", destination)
            if (channel == "Email" and not EMAIL.fullmatch(normalized)) or (channel != "Email" and len(normalized) < 3):
                raise ValueError("Every recipient needs a valid address or phone number for this channel.")
        if normalized in seen:
            raise ValueError("Each campaign recipient must have a unique destination.")
        seen.add(normalized)
        chat_id = ""
        if channel == "Telegram":
            row = conn.execute("SELECT telegram_chat_id FROM client_contacts WHERE id = ?", (contact_id,)).fetchone()
            chat_id = row["telegram_chat_id"] if row else ""
        recipients.append((campaign_id, contact_id, contact["name"], contact["clientName"], destination, chat_id))

    conn.execute("DELETE FROM campaign_recipients WHERE campaign_id = ?", (campaign_id,))
    for recipient in recipients:
        conn.execute(
            "INSERT INTO campaign_recipients (campaign_id, contact_id, contact_name, client_name, destination, telegram_chat_id) VALUES (?, ?, ?, ?, ?, ?)",
            recipient,
        )


def _event(conn, campaign_id, action, actor, timestamp, detail=""):
    conn.execute(
        "INSERT INTO campaign_events (campaign_id, action, actor, detail, created_at) VALUES (?, ?, ?, ?, ?)",
        (campaign_id, action, actor, detail, timestamp),
    )


def _edit_draft(conn, row, campaign_id, payload, clients, actor, timestamp):
    if row and (row["status"] != "Draft" or row["archived"]):
        raise ValueError("Only an active draft can be edited.")
    name = _field(payload, "name", 160, row["name"] if row else "")
    channel = _field(payload, "channel", 16, row["channel"] if row else "Email")
    message = _field(payload, "message", 6000, row["message"] if row else "")
    planned_on = _field(payload, "plannedOn", 10, row["planned_on"] if row else "")
    if not name or channel not in CHANNELS:
        raise ValueError("Enter a campaign name and choose a channel.")
    if planned_on:
        try:
            planned_on = date.fromisoformat(planned_on).isoformat()
        except ValueError:
            raise ValueError("Enter a valid planned date.") from None
    if row:
        conn.execute(
            "UPDATE campaigns SET name = ?, channel = ?, planned_on = ?, message = ?, updated_at = ? WHERE id = ?",
            (name, channel, planned_on, message, timestamp, campaign_id),
        )
    else:
        conn.execute(
            "INSERT INTO campaigns (id, name, channel, planned_on, message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (campaign_id, name, channel, planned_on, message, timestamp, timestamp),
        )
    if not row or "contactIds" in payload or channel != row["channel"]:
        contact_ids = payload.get("contactIds", [item["contact_id"] for item in _recipients(conn, campaign_id)])
        _replace_audience(conn, campaign_id, clients, channel, contact_ids)
    _event(conn, campaign_id, "Draft updated" if row else "Campaign created", actor, timestamp)


def _transition(conn, row, action, clients, actor, timestamp):
    campaign_id = row["id"]
    status = row["status"]
    archived = row["archived"]
    if action == "archive" and not archived:
        archived = 1
        label = "Campaign archived"
    elif action == "restore" and archived:
        archived = 0
        label = "Campaign restored"
    elif action == "start" and status == "Draft" and not archived:
        contact_ids = [item["contact_id"] for item in _recipients(conn, campaign_id)]
        if not contact_ids:
            raise ValueError("Add at least one recipient before starting the campaign.")
        _replace_audience(conn, campaign_id, clients, row["channel"], contact_ids)
        status = "In Progress"
        label = "Campaign started"
    elif action == "complete" and status == "In Progress" and not archived:
        if any(item["status"] == "Pending" for item in _recipients(conn, campaign_id)):
            raise ValueError("Record an outcome for every recipient before completing the campaign.")
        status = "Completed"
        label = "Campaign completed"
    else:
        raise ValueError("That change does not apply to this campaign.")
    conn.execute(
        "UPDATE campaigns SET status = ?, archived = ?, updated_at = ? WHERE id = ?",
        (status, archived, timestamp, campaign_id),
    )
    _event(conn, campaign_id, label, actor, timestamp)


def save_campaign(payload, clients, actor, campaign_id=None, contact_id=None):
    with get_connection() as conn:
        lock_writes(conn, "campaigns")
        row = None
        if campaign_id:
            row = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
            if not row:
                return None
        else:
            campaign_id = f"CMP-{uuid4().hex}"
        timestamp = _now()
        if contact_id:
            status = _field(payload, "status", 16)
            if row["status"] != "In Progress" or row["archived"] or status not in RECIPIENT_STATUSES:
                raise ValueError("Choose a valid outcome for an active campaign.")
            recipient = conn.execute(
                "SELECT * FROM campaign_recipients WHERE campaign_id = ? AND contact_id = ?",
                (campaign_id, contact_id),
            ).fetchone()
            if not recipient:
                return None
            if recipient["status"] != status:
                conn.execute(
                    "UPDATE campaign_recipients SET status = ? WHERE campaign_id = ? AND contact_id = ?",
                    (status, campaign_id, contact_id),
                )
                conn.execute("UPDATE campaigns SET updated_at = ? WHERE id = ?", (timestamp, campaign_id))
                _event(conn, campaign_id, status, actor, timestamp, recipient["contact_name"])
        elif row and "action" in payload:
            _transition(conn, row, _field(payload, "action", 16), clients, actor, timestamp)
        else:
            _edit_draft(conn, row, campaign_id, payload, clients, actor, timestamp)
        saved = conn.execute("SELECT * FROM campaigns WHERE id = ? AND deleted_at IS NULL", (campaign_id,)).fetchone()
        return _detail(conn, saved)
