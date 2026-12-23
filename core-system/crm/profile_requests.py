"""Company details edited from the client portal.

Portal customers save their company's contact details straight away. Changes to the
legal details that appear on tax filings (company name, registration number,
VAT/TIN, business type) wait as one pending request per company until staff with
client edit access approve or decline it.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from . import telegram_alerts
from .database import get_connection

# field: (column, longest value)
LEGAL_FIELDS = {
    "companyName": ("company_name", 160),
    "registrationNumber": ("registration_number", 80),
    "taxVatTin": ("tax_vat_tin", 80),
    "businessType": ("business_type", 120),
}
CONTACT_FIELDS = {
    "contactPerson": ("contact_person", 160),
    "phone": ("phone", 80),
    "email": ("email", 254),
    "companyEmail": ("company_email", 254),
    "address": ("address", 300),
}
FIELDS = {**LEGAL_FIELDS, **CONTACT_FIELDS}
REQUIRED = ("companyName", "registrationNumber", "contactPerson", "phone", "email")
EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
MAX_TEXT = 2000


def _timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def company_profile(row) -> dict[str, Any]:
    """The details a portal customer sees and edits for their own company."""
    return {"id": row["id"], "code": row["code"], **{field: row[column] for field, (column, _) in FIELDS.items()}}


def _row(row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "clientId": row["client_id"],
        "clientName": row["company_name"] or "",
        "changes": json.loads(row["changes"]),
        "previous": json.loads(row["previous"]),
        "status": row["status"],
        "requestedBy": row["requested_by_name"],
        "requestedAt": row["requested_at"],
        "decidedBy": row["decided_by"],
        "decidedAt": row["decided_at"],
        "response": row["response"],
    }


def _select(conn, where: str, params: tuple = (), suffix: str = ""):
    return conn.execute(f"""
        SELECT r.*, c.company_name FROM client_profile_requests r
        JOIN clients c ON c.id = r.client_id
        WHERE c.deleted_at IS NULL AND ({where}) ORDER BY r.created_seq DESC {suffix}
    """, params).fetchall()


def list_pending(conn) -> list[dict[str, Any]]:
    """Every company's waiting request, for staff."""
    return [_row(row) for row in _select(conn, "r.status = 'Pending'")]


def latest(conn, client_id: str) -> dict[str, Any] | None:
    """The waiting request, or the last answered one, for the company's portal."""
    rows = _select(conn, "r.client_id = ? AND r.status <> 'Cancelled'", (client_id,), "LIMIT 1")
    return _row(rows[0]) if rows else None


def _clean(field: str, value) -> str:
    if not isinstance(value, str):
        raise ValueError("Invalid request fields.")
    value = value.strip()
    if len(value) > FIELDS[field][1]:
        raise ValueError("One of the company details is too long.")
    return value


def submit(user: dict[str, Any], client_id: str, payload: dict[str, Any], record_activity, apply_update) -> None:
    """Save contact details now and keep legal changes as the company's one pending request.

    The form sends what the customer wants the details to be. A legal field left out
    keeps the value already waiting for review; sending the current values again
    withdraws the request.
    """
    wanted = {field: _clean(field, payload[field]) for field in FIELDS if field in payload}
    with get_connection() as conn:
        # Lock the company so two people saving at once cannot leave two pending requests.
        company = conn.execute(
            "SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (client_id,)
        ).fetchone()
        if not company:
            raise ValueError("Client not found")
        pending = conn.execute(
            "SELECT * FROM client_profile_requests WHERE client_id = ? AND status = 'Pending' FOR UPDATE", (client_id,)
        ).fetchone()
        waiting = json.loads(pending["changes"]) if pending else {}
        current = company_profile(company)
        result = {**current, **waiting, **wanted}
        if any(not result[field] for field in REQUIRED):
            raise ValueError("Enter the company name, registration number, contact person, phone and contact email.")
        for field in ("email", "companyEmail"):
            if result[field] and not EMAIL.fullmatch(result[field]):
                raise ValueError("Enter a valid email address.")

        contact = {field: result[field] for field in CONTACT_FIELDS if result[field] != current[field]}
        if contact:
            apply_update(conn, client_id, contact)
            record_activity(conn, user["name"], "updated company contact details", company["company_name"], client_id)

        legal = {field: result[field] for field in LEGAL_FIELDS if result[field] != current[field]}
        if legal == waiting:
            return
        if not legal:
            conn.execute(
                "UPDATE client_profile_requests SET status = 'Cancelled', decided_by = ?, decided_at = ? WHERE id = ?",
                (user["name"], _timestamp(), pending["id"]),
            )
            return
        previous = json.dumps({field: current[field] for field in legal})
        if pending:
            conn.execute("""
                UPDATE client_profile_requests
                SET changes = ?, previous = ?, requested_by = ?, requested_by_name = ?, requested_at = ? WHERE id = ?
            """, (json.dumps(legal), previous, user["id"], user["name"], _timestamp(), pending["id"]))
        else:
            conn.execute("""
                INSERT INTO client_profile_requests (id, client_id, changes, previous, requested_by, requested_by_name, requested_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (f"CPR-{uuid4().hex}", client_id, json.dumps(legal), previous, user["id"], user["name"], _timestamp()))
        record_activity(conn, user["name"], "asked to change company details", company["company_name"], client_id)
        telegram_alerts.staff(conn, "clientsEdit", client_id, "details_requested", f"/clients/{client_id}", topic=f"details:{client_id}",
                              client=company["company_name"])


def cancel(user: dict[str, Any], client_id: str) -> bool:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id FROM client_profile_requests WHERE client_id = ? AND status = 'Pending' FOR UPDATE", (client_id,)
        ).fetchone()
        if not row:
            return False
        conn.execute(
            "UPDATE client_profile_requests SET status = 'Cancelled', decided_by = ?, decided_at = ? WHERE id = ?",
            (user["name"], _timestamp(), row["id"]),
        )
        return True


def find(request_id: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        rows = _select(conn, "r.id = ?", (request_id,))
        return _row(rows[0]) if rows else None


def decide(request_id: str, approve: bool, payload: dict[str, Any], actor: str, record_activity, apply_update) -> bool:
    """Approve (apply the changes to the client record) or decline a waiting request in one transaction."""
    response = payload.get("response") or ""
    if not isinstance(response, str):
        raise ValueError("Enter a valid reply.")
    response = response.strip()
    if len(response) > MAX_TEXT:
        raise ValueError("Keep the message to 2,000 characters or fewer.")
    with get_connection() as conn:
        rows = _select(conn, "r.id = ?", (request_id,), "FOR UPDATE OF r, c")
        if not rows:
            return False
        request = rows[0]
        if request["status"] != "Pending":
            raise ValueError("This request was already answered.")
        name = request["company_name"]
        if approve:
            name = apply_update(conn, request["client_id"], json.loads(request["changes"]))["company_name"]
        conn.execute(
            "UPDATE client_profile_requests SET status = ?, decided_by = ?, decided_at = ?, response = ? WHERE id = ?",
            ("Approved" if approve else "Declined", actor, _timestamp(), response, request_id),
        )
        record_activity(conn, actor, "approved company detail changes" if approve else "declined company detail changes",
                        name, request["client_id"])
        telegram_alerts.company(conn, request["client_id"], "details_approved" if approve else "details_declined", "/portal/settings#company")
        return True
