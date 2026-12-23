"""Service requests from the client portal.

A portal customer asks for a catalog service. Staff with contract management
access either assign it (``repository.create_engagement`` with ``requestId``
calls ``approve`` in the same transaction) or decline it with a reply.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from . import telegram_alerts
from .database import get_connection

MAX_TEXT = 2000
MAX_PENDING = 10


def _timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _row(row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "clientId": row["client_id"],
        "clientName": row["company_name"] or "",
        "serviceId": row["service_id"],
        "serviceName": row["service_name"],
        "note": row["note"],
        "status": row["status"],
        "requestedBy": row["requested_by_name"],
        "requestedAt": row["requested_at"],
        "decidedBy": row["decided_by"],
        "decidedAt": row["decided_at"],
        "response": row["response"],
        "engagementId": row["engagement_id"],
    }


def _select(conn, where: str = "TRUE", params: tuple = (), suffix: str = ""):
    return conn.execute(f"""
        SELECT r.*, c.company_name FROM service_requests r
        LEFT JOIN clients c ON c.id = r.client_id
        WHERE r.deleted_at IS NULL AND c.deleted_at IS NULL AND ({where}) ORDER BY r.created_seq DESC {suffix}
    """, params).fetchall()


def list_requests(conn, client_id: str | None = None) -> list[dict[str, Any]]:
    """Every request for staff, or one company's requests for its portal."""
    if client_id is None:
        return [_row(row) for row in _select(conn)]
    return [_row(row) for row in _select(conn, "r.client_id = ?", (client_id,))]


def _text(value, label: str) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValueError(f"Enter a valid {label}.")
    value = value.strip()
    if len(value) > MAX_TEXT:
        raise ValueError("Keep the message to 2,000 characters or fewer.")
    return value


def submit(user: dict[str, Any], client_id: str, payload: dict[str, Any], services: list[dict], record_activity) -> None:
    service = next((item for item in services if item["id"] == payload.get("serviceId")), None)
    if service is None:
        raise ValueError("Choose a valid service type.")
    note = _text(payload.get("note"), "note")
    with get_connection() as conn:
        # Serialise requests per company so the pending limit and the one-pending-per-service rule hold.
        company = conn.execute("SELECT company_name FROM clients WHERE id = ? FOR UPDATE", (client_id,)).fetchone()
        if not company:
            raise ValueError("Client not found")
        pending = conn.execute(
            "SELECT service_id FROM service_requests WHERE client_id = ? AND status = 'Pending'", (client_id,)
        ).fetchall()
        if any(row["service_id"] == service["id"] for row in pending):
            raise ValueError("You already requested this service. Our team will reply soon.")
        if len(pending) >= MAX_PENDING:
            raise ValueError("You have 10 requests waiting. Please wait for a reply before asking for more.")
        request_id = f"SRQ-{uuid4().hex}"
        conn.execute("""
            INSERT INTO service_requests (id, client_id, service_id, service_name, note, requested_by, requested_by_name, requested_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (request_id, client_id, service["id"], service["name"], note,
              user["id"], user["name"], _timestamp()))
        record_activity(conn, user["name"], f"requested {service['shortName']}", company["company_name"], client_id)
        telegram_alerts.staff(conn, "contractsManage", client_id, "service_requested", f"/services?serviceRequest={request_id}",
                              client=company["company_name"], service=service["name"])


def cancel(user: dict[str, Any], client_id: str, request_id: str) -> bool:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT status FROM service_requests WHERE id = ? AND client_id = ? AND deleted_at IS NULL FOR UPDATE",
            (request_id, client_id),
        ).fetchone()
        if not row:
            return False
        if row["status"] != "Pending":
            raise ValueError("This request was already answered.")
        conn.execute(
            "UPDATE service_requests SET status = 'Cancelled', decided_by = ?, decided_at = ? WHERE id = ?",
            (user["name"], _timestamp(), request_id),
        )
        return True


def find(request_id: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        rows = _select(conn, "r.id = ?", (request_id,))
        return _row(rows[0]) if rows else None


def decline(request_id: str, payload: dict[str, Any], actor: str, record_activity) -> bool:
    response = _text(payload.get("response"), "reply")
    with get_connection() as conn:
        rows = _select(conn, "r.id = ?", (request_id,), "FOR UPDATE OF r")
        if not rows:
            return False
        if rows[0]["status"] != "Pending":
            raise ValueError("This request was already answered.")
        conn.execute(
            "UPDATE service_requests SET status = 'Declined', decided_by = ?, decided_at = ?, response = ? WHERE id = ?",
            (actor, _timestamp(), response, request_id),
        )
        record_activity(conn, actor, f"declined a request for {rows[0]['service_name']}",
                        rows[0]["company_name"] or "", rows[0]["client_id"])
        telegram_alerts.company(conn, rows[0]["client_id"], "service_declined", "/portal/services", service=rows[0]["service_name"])
        return True


def approve(conn, request_id: str, client_id: str, engagement_id: str, actor: str, response: str = "") -> None:
    """Mark a request Approved inside the transaction that creates its engagement."""
    row = conn.execute(
        "SELECT client_id, status FROM service_requests WHERE id = ? FOR UPDATE", (request_id,)
    ).fetchone()
    if not row or row["client_id"] != client_id:
        raise ValueError("This request belongs to another client.")
    if row["status"] != "Pending":
        raise ValueError("This request was already answered.")
    conn.execute(
        "UPDATE service_requests SET status = 'Approved', decided_by = ?, decided_at = ?, response = ?, engagement_id = ? WHERE id = ?",
        (actor, _timestamp(), _text(response, "reply"), engagement_id, request_id),
    )
