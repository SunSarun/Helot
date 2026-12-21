"""Soft deletion. A deleted record keeps every column; ``deleted_at`` hides it from the API.

Nothing here removes a row. Reads elsewhere filter on ``deleted_at IS NULL`` and hide
records that belong to a deleted client.
"""

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from .database import get_connection, lock_writes
from .repository import _record_activity

# module -> (table, column that names the record, noun used in the activity log)
STAFF_RECORDS = {
    "clients": ("clients", "company_name", "client"),
    "engagements": ("engagements", "service_name", "service"),
    "documents": ("documents", "document_name", "document"),
    "tasks": ("tasks", "title", "task"),
    "communications": ("communications", "summary", "interaction"),
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def delete_record(module: str, record_id: str, actor: str) -> bool:
    table, label, noun = STAFF_RECORDS[module]
    with get_connection() as conn:
        row = conn.execute(
            f"SELECT * FROM {table} WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (record_id,),
        ).fetchone()
        if not row:
            return False
        conn.execute(f"UPDATE {table} SET deleted_at = ?, deleted_by = ? WHERE id = ?", (_now(), actor, record_id))
        client_id = record_id if module == "clients" else row["client_id"] or ""
        detail = (row[label] or "").strip()[:120]
        if module != "clients" and row["client_name"]:
            detail = f"{row['client_name']} · {detail}" if detail else row["client_name"]
        _record_activity(conn, actor, f"deleted a {noun}", detail, client_id)
        return True


def delete_user(user_id: str, actor: str) -> bool:
    """Hide an account. It is also deactivated, so it cannot sign in or be chosen anywhere."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT name FROM users WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (user_id,),
        ).fetchone()
        if not row:
            return False
        conn.execute(
            "UPDATE users SET deleted_at = ?, deleted_by = ?, status = 'Inactive' WHERE id = ?",
            (_now(), actor, user_id),
        )
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM invitations WHERE user_id = ?", (user_id,))
        _record_activity(conn, actor, "deleted a user account", row["name"])
        return True


def delete_contact(contact_id: str, client_ids: set[str], actor: str) -> bool:
    with get_connection() as conn:
        lock_writes(conn, "client_contacts")
        row = conn.execute("""
            SELECT k.name, k.client_id, c.company_name FROM client_contacts k
            JOIN clients c ON c.id = k.client_id
            WHERE c.primary_contact_id IS DISTINCT FROM k.id AND k.id = ? AND k.deleted_at IS NULL AND c.deleted_at IS NULL FOR UPDATE OF k
        """, (contact_id,)).fetchone()
        if not row or row["client_id"] not in client_ids:
            return False
        conn.execute("UPDATE client_contacts SET deleted_at = ?, deleted_by = ? WHERE id = ?", (_now(), actor, contact_id))
        _record_activity(conn, actor, "deleted a contact", f"{row['company_name']} · {row['name']}", row["client_id"])
        return True


def delete_campaign(campaign_id: str, actor: str) -> bool:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT name FROM campaigns WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (campaign_id,),
        ).fetchone()
        if not row:
            return False
        conn.execute("UPDATE campaigns SET deleted_at = ?, deleted_by = ? WHERE id = ?", (_now(), actor, campaign_id))
        _record_activity(conn, actor, "deleted a campaign", row["name"])
        return True


def delete_service_request(user: dict[str, Any], client_id: str, request_id: str) -> bool:
    """A portal user hides one of the company's requests. A pending request is cancelled too."""
    with get_connection() as conn:
        row = conn.execute("""
            SELECT status FROM service_requests
            WHERE id = ? AND client_id = ? AND deleted_at IS NULL FOR UPDATE
        """, (request_id, client_id)).fetchone()
        if not row:
            return False
        now = _now()
        if row["status"] == "Pending":
            conn.execute(
                "UPDATE service_requests SET status = 'Cancelled', decided_by = ?, decided_at = ? WHERE id = ?",
                (user["name"], now, request_id),
            )
        conn.execute(
            "UPDATE service_requests SET deleted_at = ?, deleted_by = ? WHERE id = ?", (now, user["name"], request_id),
        )
        return True


def delete_customer_upload(user: dict[str, Any], client_id: str, document_id: str) -> bool:
    """Withdraw a checklist upload that staff have not reviewed yet.

    The file moves to ``deleted_document_files`` (nothing is lost) and the checklist
    item goes back to waiting for a file, so the customer can upload the right one.
    """
    with get_connection() as conn:
        row = conn.execute("""
            SELECT d.id, d.client_name, d.document_name, d.file_name, d.file_size, d.uploaded_by,
                   d.customer_uploaded_at, f.content, f.storage_key
            FROM documents d
            JOIN document_files f ON f.document_id = d.id
            JOIN document_submissions s ON s.document_id = d.id
            WHERE d.id = ? AND d.client_id = ? AND d.deleted_at IS NULL AND d.status = 'Pending'
              AND d.customer_uploaded_at <> ''
            FOR UPDATE OF d
        """, (document_id, client_id)).fetchone()
        if not row:
            return False
        now = _now()
        conn.execute("""
            INSERT INTO deleted_document_files
                (id, document_id, file_name, file_size, content, storage_key, uploaded_by, uploaded_at, deleted_at, deleted_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (f"DDF-{uuid4().hex}", document_id, row["file_name"], row["file_size"], row["content"], row["storage_key"],
              row["uploaded_by"], row["customer_uploaded_at"], now, user["name"]))
        conn.execute("DELETE FROM document_files WHERE document_id = ?", (document_id,))
        conn.execute("DELETE FROM document_submissions WHERE document_id = ?", (document_id,))
        conn.execute("""
            UPDATE documents SET file_name = '', file_size = '', uploaded_by = '', customer_uploaded_at = ''
            WHERE id = ?
        """, (document_id,))
        _record_activity(conn, user["name"], "deleted an uploaded file",
                         f"{row['client_name']} · {row['document_name']}", client_id)
        return True


def discard_draft_invoice(invoice_id: str, actor: str) -> bool:
    """Discards a draft invoice that was never issued. Issued invoices are financial records and stay."""
    with get_connection() as conn:
        row = conn.execute(
            """
            UPDATE invoices SET deleted_at = ?, deleted_by = ?
            WHERE id = ? AND status = 'Draft' AND deleted_at IS NULL
            RETURNING client_id, client_name
            """,
            (_now(), actor, invoice_id),
        ).fetchone()
        if row:
            _record_activity(conn, actor, "discarded a draft invoice", row["client_name"], row["client_id"])
        return bool(row)
