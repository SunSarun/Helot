"""Links that let anyone open one payment receipt, without signing in, until their expiry.

A link is a random 32-character token tied to one payment. The company's portal accounts, and
billing staff who can see the client, make, copy and stop links. A payment has at most one
working link, which all of them see. Stopping a link marks it; nothing is removed. The link
opens ``/receipt/<token>`` in the UI, which reads ``GET /api/public/receipts/<token>``.
"""
from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from . import access
from .database import get_connection

TOKEN = re.compile(r"[A-Za-z0-9_-]{32}")


def _stamp(moment: datetime) -> str:
    # One fixed UTC format, so stored times compare correctly as text.
    return moment.astimezone(timezone.utc).isoformat(timespec="seconds")


def _now() -> str:
    return _stamp(datetime.now(timezone.utc))


def _link(row) -> dict | None:
    if not row:
        return None
    return {"token": row["token"], "createdAt": row["created_at"], "expiresAt": row["expires_at"], "createdBy": row["created_by_name"]}


def _working(conn, payment_id: str):
    return conn.execute("""
        SELECT * FROM receipt_links
        WHERE payment_id = ? AND stopped_at IS NULL AND expires_at > ?
        ORDER BY created_at DESC, id LIMIT 1
    """, (payment_id, _now())).fetchone()


class SharingDisabled(ValueError):
    pass


def _policy(conn, *, lock=False):
    return conn.execute("SELECT audience, lifetime_days FROM receipt_link_settings WHERE singleton" +
                        (" FOR SHARE" if lock else "")).fetchone()


def _allow(policy, user):
    if policy["audience"] == "off":
        raise SharingDisabled("Receipt link sharing is turned off.")
    if policy["audience"] == "staff" and user["role"] == "User":
        raise SharingDisabled("Only billing staff can share receipt links.")


def current(payment_id: str, user: dict) -> dict | None:
    with get_connection(snapshot=True) as conn:
        _allow(_policy(conn), user)
        return _link(_working(conn, payment_id))


def _manageable_clients(conn, user, staff_client_ids, *, lock=False):
    if not access.allows(user["role"], "portalAccess"):
        return staff_client_ids
    # Keep a revocation scoped to the same membership until its transaction commits.
    rows = conn.execute("SELECT client_id FROM portal_memberships WHERE user_id = ?" + (" FOR SHARE" if lock else ""),
                        (user["id"],))
    return [row["client_id"] for row in rows]


def management(staff_client_ids, user, preview_id=None):
    with get_connection(snapshot=True) as conn:
        client_ids = _manageable_clients(conn, user, staff_client_ids)
        rows = conn.execute("""
            SELECT l.id, i.client_id, p.id AS payment_id, c.company_name, l.created_by_name, l.expires_at,
                   i.id AS invoice_id, i.service_name, p.amount, p.date, p.method, p.is_preview
            FROM receipt_links l JOIN payments p ON p.id = l.payment_id
            JOIN invoices i ON i.id = p.invoice_id JOIN clients c ON c.id = i.client_id
            WHERE c.id = ANY(?) AND c.deleted_at IS NULL AND i.deleted_at IS NULL AND i.status <> 'Draft'
              AND l.stopped_at IS NULL AND l.expires_at > ?
              AND (?::text IS NULL OR l.id = ?)
            ORDER BY l.expires_at, l.id
        """, (client_ids, _now(), preview_id, preview_id)).fetchall()
        if preview_id is not None:
            return rows[0] if rows else None
        policy = _policy(conn)
        return {"audience": policy["audience"], "days": policy["lifetime_days"], "links": [
            {"id": r["id"], "receipt": "RCT-" + r["payment_id"].removeprefix("PAY-"), "company": r["company_name"],
             "invoiceId": r["invoice_id"], "serviceName": r["service_name"], "amount": float(r["amount"]),
             "date": r["date"], "method": r["method"], "isPreview": bool(r["is_preview"]),
             "createdBy": r["created_by_name"], "expiresAt": r["expires_at"]} for r in rows
        ]}


def save_policy(payload):
    audience, days = payload.get("audience"), payload.get("days")
    if audience not in ("everyone", "staff", "off") or type(days) is not int or days not in (7, 30, 90):
        raise ValueError("Choose a valid sharing policy and link lifetime.")
    with get_connection() as conn:
        conn.execute("UPDATE receipt_link_settings SET audience = ?, lifetime_days = ? WHERE singleton", (audience, days))


def stop_by_id(link_id, staff_client_ids, user):
    from .repository import _record_activity
    with get_connection() as conn:
        client_ids = _manageable_clients(conn, user, staff_client_ids, lock=True)
        row = conn.execute("""
            SELECT l.id, l.stopped_at, l.payment_id, i.client_id FROM receipt_links l
            JOIN payments p ON p.id = l.payment_id JOIN invoices i ON i.id = p.invoice_id
            JOIN clients c ON c.id = i.client_id
            WHERE l.id = ? AND c.id = ANY(?) AND c.deleted_at IS NULL AND i.deleted_at IS NULL AND i.status <> 'Draft' FOR UPDATE OF l
        """, (link_id, client_ids)).fetchone()
        if not row:
            return False
        if not row["stopped_at"]:
            conn.execute("UPDATE receipt_links SET stopped_at = ?, stopped_by = ? WHERE id = ?", (_now(), user["id"], link_id))
            _record_activity(conn, user["name"], "stopped sharing a payment receipt link",
                             "RCT-" + row["payment_id"].removeprefix("PAY-"), row["client_id"])
        return True


def share(payment_id: str, client_id: str, receipt_number: str, user: dict) -> dict:
    """The payment's working link, made now when it has none."""
    from .repository import _record_activity
    with get_connection() as conn:
        policy = _policy(conn, lock=True)
        _allow(policy, user)
        # Two people pressing Share at once still get one link.
        conn.execute("SELECT id FROM payments WHERE id = ? FOR UPDATE", (payment_id,))
        row = _working(conn, payment_id)
        if row:
            return _link(row)
        created = datetime.now(timezone.utc)
        link_id = f"RLK-{uuid4().hex}"
        conn.execute("""
            INSERT INTO receipt_links (id, token, payment_id, created_by, created_by_name, created_at, expires_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (link_id, secrets.token_urlsafe(24), payment_id, user["id"], user["name"],
              _stamp(created), _stamp(created + timedelta(days=policy["lifetime_days"]))))
        _record_activity(conn, user["name"], "shared a payment receipt link", receipt_number, client_id)
        return _link(conn.execute("SELECT * FROM receipt_links WHERE id = ?", (link_id,)).fetchone())


def stop(payment_id: str, client_id: str, receipt_number: str, user: dict) -> None:
    """Stop the payment's working link; it then opens nothing for anyone."""
    from .repository import _record_activity
    with get_connection() as conn:
        _allow(_policy(conn, lock=True), user)
        stopped = conn.execute("""
            UPDATE receipt_links SET stopped_at = ?, stopped_by = ?
            WHERE payment_id = ? AND stopped_at IS NULL AND expires_at > ?
            RETURNING id
        """, (_now(), user["id"], payment_id, _now())).fetchall()
        if stopped:
            _record_activity(conn, user["name"], "stopped sharing a payment receipt link", receipt_number, client_id)


def opened(token: str):
    """The working link for ``token`` with its ``client_id``, ``invoice_id`` and ``payment_id``, or None.

    Links of deleted clients and invoices open nothing.
    """
    if not isinstance(token, str) or not TOKEN.fullmatch(token):
        return None
    with get_connection(snapshot=True) as conn:
        return conn.execute("""
            SELECT l.*, p.invoice_id, i.client_id FROM receipt_links l
            JOIN payments p ON p.id = l.payment_id
            JOIN invoices i ON i.id = p.invoice_id AND i.deleted_at IS NULL
            JOIN clients c ON c.id = i.client_id AND c.deleted_at IS NULL
            WHERE (SELECT audience FROM receipt_link_settings WHERE singleton) <> 'off'
              AND l.token = ? AND l.stopped_at IS NULL AND l.expires_at > ?
        """, (token, _now())).fetchone()


def public_receipt(invoice: dict, payment: dict, client: dict, link) -> dict:
    """What someone with the link sees: the receipt, the invoice it paid, and the company."""
    from .billing_documents import receipt_figures
    return {
        "receipt": {
            "number": payment["receiptNumber"], "date": payment["date"], "amount": payment["amount"],
            "method": payment["method"], "reference": payment["reference"], "paymentType": payment["paymentType"],
            "isPreview": payment["isPreview"],
            "allocations": [{"description": item["description"], "amount": item["amount"], "balanceAfter": item["balanceAfter"]}
                            for item in payment["allocations"] if round(item["amount"] * 100)],
            **receipt_figures(invoice, payment),
        },
        "invoice": {"id": invoice["id"], "issuedFullDate": invoice["issuedFullDate"], "dueFullDate": invoice["dueFullDate"],
                    "total": invoice["total"], "vatAmount": invoice["vatAmount"]},
        "company": client,
        "expiresAt": link["expires_at"],
    }
