"""Client contacts and manually tracked outreach campaigns."""

from datetime import date, datetime, timezone
import re
from uuid import uuid4

from .database import get_connection, lock_writes


CHANNELS = {"Email", "Phone", "SMS"}
RECIPIENT_STATUSES = {"Pending", "Sent", "Skipped"}
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _field(payload, key, limit, default=""):
    value = payload.get(key, default)
    if not isinstance(value, str) or len(value.strip()) > limit:
        raise ValueError("Check the field lengths and try again.")
    return value.strip()


def _contact(row, client, include_notes):
    return {
        "id": row["id"],
        "clientId": client["id"],
        "clientName": client["companyName"],
        "name": row["name"],
        "jobTitle": row["job_title"],
        "email": row["email"],
        "phone": row["phone"],
        "notes": row["notes"] if include_notes else "",
        "primary": False,
        "archived": bool(row["archived"]),
    }


def _contacts(conn, clients, include_notes=False):
    by_id = {client["id"]: client for client in clients}
    if not by_id:
        return []
    result = [
        {
            "id": f"primary-{client['id']}",
            "clientId": client["id"],
            "clientName": client["companyName"],
            "name": client["contactPerson"],
            "jobTitle": "",
            "email": client["email"],
            "phone": client["phone"],
            "notes": "",
            "primary": True,
            "archived": False,
        }
        for client in clients
        if client["contactPerson"]
    ]
    placeholders = ", ".join("?" for _ in by_id)
    result.extend(
        _contact(row, by_id[row["client_id"]], include_notes)
        for row in conn.execute(
            f"SELECT * FROM client_contacts WHERE client_id IN ({placeholders})",
            tuple(by_id),
        )
    )
    return sorted(result, key=lambda contact: (contact["name"].casefold(), contact["clientName"].casefold()))


def list_contacts(clients, include_notes):
    with get_connection() as conn:
        return _contacts(conn, clients, include_notes)


def save_contact(payload, clients, contact_id=None):
    by_id = {client["id"]: client for client in clients}
    with get_connection() as conn:
        lock_writes(conn, "client_contacts")
        row = None
        if contact_id:
            row = conn.execute("SELECT * FROM client_contacts WHERE id = ?", (contact_id,)).fetchone()
            if not row or row["client_id"] not in by_id:
                return None
        client_id = row["client_id"] if row else _field(payload, "clientId", 128)
        client = by_id.get(client_id)
        if not client:
            return None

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
            notes = _field(payload, "notes", 2000, row["notes"] if row else "")
            if not name or not (email or phone):
                raise ValueError("Enter a contact name and an email address or phone number.")
            if email and not EMAIL.fullmatch(email):
                raise ValueError("Enter a valid email address.")
            fields = (name, title, email, phone, notes)
            if row:
                conn.execute(
                    "UPDATE client_contacts SET name = ?, job_title = ?, email = ?, phone = ?, notes = ? WHERE id = ?",
                    (*fields, contact_id),
                )
            else:
                contact_id = f"CT-{uuid4().hex}"
                conn.execute(
                    "INSERT INTO client_contacts (id, client_id, name, job_title, email, phone, notes) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (contact_id, client_id, *fields),
                )
        saved = conn.execute("SELECT * FROM client_contacts WHERE id = ?", (contact_id,)).fetchone()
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
    campaign = _campaign(row)
    campaign["recipients"] = [
        {
            "contactId": recipient["contact_id"],
            "contactName": recipient["contact_name"],
            "clientName": recipient["client_name"],
            "destination": recipient["destination"],
            "status": recipient["status"],
        }
        for recipient in _recipients(conn, row["id"])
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
            ORDER BY c.updated_at DESC, c.id
        """)
        return [
            {**_campaign(row), "recipientCount": row["recipient_count"], "sentCount": row["sent_count"]}
            for row in rows
        ]


def get_campaign(campaign_id):
    with get_connection(snapshot=True) as conn:
        row = conn.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
        return _detail(conn, row) if row else None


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
        destination = contact["email"] if channel == "Email" else contact["phone"]
        normalized = destination.casefold() if channel == "Email" else re.sub(r"\D", "", destination)
        if (channel == "Email" and not EMAIL.fullmatch(normalized)) or (channel != "Email" and len(normalized) < 3):
            raise ValueError("Every recipient needs a valid address or phone number for this channel.")
        if normalized in seen:
            raise ValueError("Each campaign recipient must have a unique destination.")
        seen.add(normalized)
        recipients.append((campaign_id, contact_id, contact["name"], contact["clientName"], destination))

    conn.execute("DELETE FROM campaign_recipients WHERE campaign_id = ?", (campaign_id,))
    for recipient in recipients:
        conn.execute(
            "INSERT INTO campaign_recipients (campaign_id, contact_id, contact_name, client_name, destination) VALUES (?, ?, ?, ?, ?)",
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
            row = conn.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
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
        saved = conn.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
        return _detail(conn, saved)
