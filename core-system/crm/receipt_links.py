"""Links that let anyone open one invoice, payment receipt or file, without signing in, until their expiry.

A link is a random 32-character token tied to one invoice, one payment or one file in Files (``kind``:
"invoice", "receipt" or "file"). The company's portal accounts, and billing staff who can see the
client, make, copy and stop the links of invoices and receipts. For a file it is the staff who may
share it (crm/drive.py). Each of them has at most one working link, which all of these people see.
Stopping a link marks it; nothing is removed. A link opens ``/<kind>/<token>`` in the UI, which reads
``GET /api/public/<kind>s/<token>``. A link of one kind never opens another. One sharing policy covers
them all: how long new links last, and turning sharing off, which pauses every link.
A shared invoice or receipt is also listed in Files, and its link shows the signature it has there
(crm/billing_files.py).
"""
from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from . import access
from .database import get_connection

TOKEN = re.compile(r"[A-Za-z0-9_-]{32}")
# kind: (the link's column, the table it names, how History describes the link, the table of its links)
KINDS = {
    "receipt": ("payment_id", "payments", "a payment receipt link", "receipt_links"),
    "invoice": ("invoice_id", "invoices", "an invoice link", "receipt_links"),
    "file": ("item_id", "drive_items", "a file link", "drive_links"),
}
# A file in someone's My files is theirs alone, so nobody else could stop its link: the link works only while
# the account that made it is active. Files in team and client folders have other people looking after them.
FILE_WORKS = """ AND EXISTS (
    SELECT 1 FROM drive_items d LEFT JOIN users u ON u.id = l.created_by
    WHERE d.id = l.item_id AND d.deleted_at IS NULL
      AND (left(d.space, 5) <> 'user:' OR (u.status = 'Active' AND u.deleted_at IS NULL)))
"""
# The payment is missing for an invoice link; the invoice is always there.
JOINS = """
    LEFT JOIN payments p ON p.id = l.payment_id
    JOIN invoices i ON i.id = COALESCE(l.invoice_id, p.invoice_id) AND i.deleted_at IS NULL AND i.status <> 'Draft'
    JOIN clients c ON c.id = i.client_id AND c.deleted_at IS NULL
"""


def _stamp(moment: datetime) -> str:
    # One fixed UTC format, so stored times compare correctly as text.
    return moment.astimezone(timezone.utc).isoformat(timespec="seconds")


def _now() -> str:
    return _stamp(datetime.now(timezone.utc))


def _link(row) -> dict | None:
    if not row:
        return None
    return {"token": row["token"], "createdAt": row["created_at"], "expiresAt": row["expires_at"], "createdBy": row["created_by_name"]}


def _working(conn, kind: str, record_id: str):
    column, _, _, links = KINDS[kind]
    return conn.execute(f"""
        SELECT l.* FROM {links} l
        WHERE l.{column} = ? AND l.stopped_at IS NULL AND l.expires_at > ? {FILE_WORKS if kind == "file" else ""}
        ORDER BY l.created_at DESC, l.id LIMIT 1
    """, (record_id, _now())).fetchone()


def working(conn, record_ids) -> dict:
    """The working links of these invoices and payments by record ID; none while sharing is off."""
    return {row["record_id"]: _link(row) for row in conn.execute("""
        SELECT l.*, COALESCE(l.payment_id, l.invoice_id) AS record_id FROM receipt_links l
        WHERE COALESCE(l.payment_id, l.invoice_id) = ANY(?) AND l.stopped_at IS NULL AND l.expires_at > ?
          AND (SELECT audience FROM receipt_link_settings WHERE singleton) <> 'off'
        ORDER BY l.created_at, l.id DESC
    """, (list(record_ids), _now()))}


def working_files(conn, item_ids=None) -> dict:
    """The working links of these files, or of every file, by file ID; none while sharing is off."""
    return {row["item_id"]: _link(row) for row in conn.execute(f"""
        SELECT l.* FROM drive_links l
        WHERE (?::text[] IS NULL OR l.item_id = ANY(?)) AND l.stopped_at IS NULL AND l.expires_at > ? {FILE_WORKS}
          AND (SELECT audience FROM receipt_link_settings WHERE singleton) <> 'off'
        ORDER BY l.created_at, l.id DESC
    """, (item_ids, item_ids, _now()))}


def _kind(row) -> str:
    return "invoice" if row["payment_id"] is None else "receipt"


def receipt_number(payment_id: str) -> str:
    return "RCT-" + payment_id.removeprefix("PAY-")


class SharingDisabled(ValueError):
    pass


def _policy(conn, *, lock=False):
    return conn.execute("SELECT audience, lifetime_days FROM receipt_link_settings WHERE singleton" +
                        (" FOR SHARE" if lock else "")).fetchone()


def _allow(policy, user):
    if policy["audience"] == "off":
        raise SharingDisabled("Link sharing is turned off.")
    if policy["audience"] == "staff" and user["role"] == "User":
        raise SharingDisabled("Only billing staff can share links to invoices and receipts.")


def current(kind: str, record_id: str, user: dict) -> dict | None:
    with get_connection(snapshot=True) as conn:
        _allow(_policy(conn), user)
        return _link(_working(conn, kind, record_id))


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
        rows = conn.execute(f"""
            SELECT l.id, i.client_id, l.payment_id, c.company_name, l.created_by_name, l.expires_at,
                   i.id AS invoice_id, i.service_name, i.total, i.issued_full_date, p.amount, p.date, p.method, p.is_preview
            FROM receipt_links l {JOINS}
            WHERE c.id = ANY(?) AND l.stopped_at IS NULL AND l.expires_at > ?
              AND (?::text IS NULL OR l.id = ?)
            ORDER BY l.created_at DESC, i.created_seq DESC, l.id
        """, (client_ids, _now(), preview_id, preview_id)).fetchall()
        if preview_id is not None:
            return rows[0] if rows else None
        policy = _policy(conn)
        return {"audience": policy["audience"], "days": policy["lifetime_days"], "links": [
            {"id": r["id"], "kind": _kind(r), "company": r["company_name"],
             "invoiceId": r["invoice_id"], "serviceName": r["service_name"],
             "createdBy": r["created_by_name"], "expiresAt": r["expires_at"],
             **({"amount": float(r["total"]), "date": r["issued_full_date"]} if r["payment_id"] is None else
                {"receipt": receipt_number(r["payment_id"]), "amount": float(r["amount"]), "date": r["date"],
                 "method": r["method"], "isPreview": bool(r["is_preview"])})} for r in rows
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
        row = conn.execute(f"""
            SELECT l.id, l.stopped_at, l.payment_id, i.id AS invoice_id, i.client_id FROM receipt_links l {JOINS}
            WHERE l.id = ? AND c.id = ANY(?) FOR UPDATE OF l
        """, (link_id, client_ids)).fetchone()
        if not row:
            return False
        if not row["stopped_at"]:
            conn.execute("UPDATE receipt_links SET stopped_at = ?, stopped_by = ? WHERE id = ?", (_now(), user["id"], link_id))
            kind = _kind(row)
            _record_activity(conn, user["name"], f"stopped sharing {KINDS[kind][2]}",
                             row["invoice_id"] if kind == "invoice" else receipt_number(row["payment_id"]), row["client_id"])
        return True


def share(kind: str, record_id: str, client_id: str, number: str, user: dict) -> dict:
    """The working link of an invoice, payment or file, made now when it has none.

    ``number`` is for the client's History; a file outside client folders has no ``client_id`` and is not in it.
    """
    from .repository import _record_activity
    column, table, words, links = KINDS[kind]
    with get_connection() as conn:
        policy = _policy(conn, lock=True)
        _allow(policy, user)
        # Two people pressing Share at once still get one link.
        conn.execute(f"SELECT id FROM {table} WHERE id = ? FOR UPDATE", (record_id,))
        row = _working(conn, kind, record_id)
        if row:
            return _link(row)
        created = datetime.now(timezone.utc)
        link_id = f"RLK-{uuid4().hex}"
        conn.execute(f"""
            INSERT INTO {links} (id, token, {column}, created_by, created_by_name, created_at, expires_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (link_id, secrets.token_urlsafe(24), record_id, user["id"], user["name"],
              _stamp(created), _stamp(created + timedelta(days=policy["lifetime_days"]))))
        if client_id:
            _record_activity(conn, user["name"], f"shared {words}", number, client_id)
        return _link(conn.execute(f"SELECT * FROM {links} WHERE id = ?", (link_id,)).fetchone())


def stop(kind: str, record_id: str, client_id: str, number: str, user: dict) -> None:
    """Stop the working link of an invoice, payment or file; it then opens nothing for anyone."""
    with get_connection() as conn:
        _allow(_policy(conn, lock=True), user)
        stop_working(conn, kind, record_id, client_id, number, user)


def stop_working(conn, kind: str, record_id: str, client_id: str, number: str, user: dict) -> None:
    from .repository import _record_activity
    column, _, words, links = KINDS[kind]
    stopped = conn.execute(f"""
        UPDATE {links} SET stopped_at = ?, stopped_by = ?
        WHERE {column} = ? AND stopped_at IS NULL AND expires_at > ?
        RETURNING id
    """, (_now(), user["id"], record_id, _now())).fetchall()
    if stopped and client_id:
        _record_activity(conn, user["name"], f"stopped sharing {words}", number, client_id)


def opened(kind: str, token: str):
    """The working invoice or receipt link for ``token`` with its ``client_id``, ``invoice_id`` and ``payment_id``, or None.

    Links of deleted clients and invoices open nothing.
    """
    if not isinstance(token, str) or not TOKEN.fullmatch(token):
        return None
    with get_connection(snapshot=True) as conn:
        return conn.execute(f"""
            SELECT l.payment_id, l.expires_at, i.id AS invoice_id, i.client_id FROM receipt_links l {JOINS}
            WHERE (SELECT audience FROM receipt_link_settings WHERE singleton) <> 'off'
              AND l.{KINDS[kind][0]} IS NOT NULL AND l.token = ? AND l.stopped_at IS NULL AND l.expires_at > ?
        """, (token, _now())).fetchone()


def opened_file(conn, token: str):
    """The working file link for ``token`` with its ``item_id``, or None. crm/drive.py checks the file itself."""
    if not isinstance(token, str) or not TOKEN.fullmatch(token):
        return None
    return conn.execute(f"""
        SELECT l.item_id, l.expires_at FROM drive_links l
        WHERE (SELECT audience FROM receipt_link_settings WHERE singleton) <> 'off'
          AND l.token = ? AND l.stopped_at IS NULL AND l.expires_at > ? {FILE_WORKS}
    """, (token, _now())).fetchone()


def public_view(invoice: dict, payment: dict | None, client: dict, link, signature: dict | None = None) -> dict:
    """What someone with the link sees: a receipt, or without a payment the invoice, signed when its PDF is."""
    view = public_receipt(invoice, payment, client, link) if payment else public_invoice(invoice, client, link)
    if signature:
        view["signature"] = {**{key: signature[key] for key in ("image", "name", "title", "changed")}, "at": signature["at"].isoformat()}
    return view


def public_invoice(invoice: dict, client: dict, link) -> dict:
    """The invoice as its PDF shows it now: lines, totals, payments received and the company.

    Named fields only, so notes, tasks and staff names on the record never reach the public page.
    """
    return {
        "invoice": {
            **{key: invoice[key] for key in ("id", "issuedFullDate", "dueFullDate", "status", "isOverdue", "subtotal",
                                             "vatRate", "vatAmount", "total", "paidAmount", "balance")},
            "lines": [{key: line[key] for key in ("description", "total", "paidAmount", "balance")} for line in invoice["lines"]],
            "payments": [{key: item[key] for key in ("receiptNumber", "date", "method", "amount", "isPreview")}
                         for item in invoice["payments"]],
        },
        "company": client,
        "expiresAt": link["expires_at"],
    }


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
