"""Invoices and receipts in Files: the ones someone exported as a PDF or shared by link.

Billing staff find them under **Invoices and receipts**, for every client they work with and in each
client's folder (crm/drive.py). A row names one invoice or one payment and keeps the signature put on
it. The PDF is never stored: Files and the share link print it from the record each time, so payments,
balances and client details are always current, and both show the same signed copy. When the record
changed after it was signed, the document says so beside the signature.

Staff add an entry by downloading, signing or sharing; a client adds one by sharing a link. Taking an
entry out of Files drops its signature and stops its link. The row is marked, never removed, and the
invoice and its payments stay in Billing.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from uuid import uuid4

from . import client_delivery, files, receipt_links
from .billing_documents import documents_file, receipt_figures
from .database import get_connection
from .printing import cents
from .receipt_links import JOINS, KINDS

SIGNATURE = ("signature_image", "signed_by", "signed_by_name", "signed_title", "signed_at", "signed_digest")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _key(invoice: dict, payment: dict | None) -> tuple[str, str]:
    """The document's kind and the ID of its record."""
    return ("receipt", payment["id"]) if payment else ("invoice", invoice["id"])


def _digest(invoice: dict, payment: dict | None, client: dict) -> str:
    """A fingerprint of what the document says, to tell later whether it changed after signing.

    Being overdue is left out: that comes with the calendar, not from a change to the record.
    """
    said = [
        [client[key] for key in ("name", "code", "taxVatTin", "address")],
        [invoice["id"], invoice["issuedFullDate"], invoice["dueFullDate"], cents(invoice["total"]), cents(invoice["vatAmount"])],
    ]
    if payment:
        said += [
            [payment["receiptNumber"], payment["date"], cents(payment["amount"]), payment["method"], payment["reference"], payment["paymentType"]],
            [[item["description"], cents(item["amount"]), cents(item["balanceAfter"])] for item in payment["allocations"]],
            [cents(amount) for amount in receipt_figures(invoice, payment).values()],
        ]
    else:
        said += [
            [cents(invoice["paidAmount"]), cents(invoice["balance"])],
            [[line["description"], cents(line["total"]), cents(line["paidAmount"])] for line in invoice["lines"]],
            [[item["receiptNumber"], item["date"], item["method"], cents(item["amount"])] for item in invoice["payments"]],
        ]
    return hashlib.sha256(json.dumps(said, ensure_ascii=False).encode()).hexdigest()


def save(records: list[tuple], user: dict, signature: dict | None = None) -> None:
    """Put (invoice, payment or None, company) records in Files, or move those already there to the top.

    A signature replaces the one an entry has; without one, the entry keeps its own.
    """
    now = _now()
    again = ", ".join(f"{column} = excluded.{column}" for column in ("updated_at", *(SIGNATURE if signature else ())))
    with get_connection() as conn:
        # Always in the same order, so two people exporting the same documents cannot block each other.
        for invoice, payment, client in sorted(records, key=lambda record: _key(*record[:2])):
            kind, record_id = _key(invoice, payment)
            column = KINDS[kind][0]
            signed = (signature["image"], user["id"], signature["name"], signature["title"],
                      signature["at"].isoformat(timespec="seconds"), _digest(invoice, payment, client)) if signature else ("",) * len(SIGNATURE)
            conn.execute(f"""
                INSERT INTO billing_files (id, {column}, created_by, created_by_name, created_at, updated_at, {", ".join(SIGNATURE)})
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT ({column}) WHERE deleted_at IS NULL DO UPDATE SET {again}
            """, (f"BFL-{uuid4().hex}", record_id, user["id"], user["name"], now, now, *signed))


def _signature(row, record: tuple) -> dict | None:
    """The entry's signature as crm/signatures.py prints it, or None when it was never signed."""
    if not row or not row["signature_image"]:
        return None
    return {"image": row["signature_image"], "name": row["signed_by_name"], "title": row["signed_title"],
            "at": datetime.fromisoformat(row["signed_at"]), "changed": row["signed_digest"] != _digest(*record)}


def signature(record: tuple) -> dict | None:
    """The signature on an invoice or receipt in Files, for its share link."""
    kind, record_id = _key(*record[:2])
    with get_connection(snapshot=True) as conn:
        row = conn.execute(f"SELECT * FROM billing_files WHERE {KINDS[kind][0]} = ? AND deleted_at IS NULL", (record_id,)).fetchone()
    return _signature(row, record)


def counts(conn, client_ids) -> dict:
    """How many invoices and receipts of each client are in Files."""
    return {row["client_id"]: int(row["total"]) for row in conn.execute(f"""
        SELECT c.id AS client_id, COUNT(*) AS total FROM billing_files l {JOINS}
        WHERE c.id = ANY(?) AND l.deleted_at IS NULL GROUP BY c.id
    """, (list(client_ids),))}


def _entry(row, record: tuple, link: dict | None) -> dict:
    invoice, payment, client = record
    kind, _ = _key(invoice, payment)
    number = payment["receiptNumber"] if payment else invoice["id"]
    signed = _signature(row, record)
    return {
        "id": row["id"], "kind": "file", "name": f"{number}{'-signed' if signed else ''}.pdf", "size": "", "bytes": 0,
        "createdAt": row["created_at"], "updatedAt": row["updated_at"], "addedBy": row["created_by_name"],
        "download": f"/drive/billing/{row['id']}/download",
        "canEdit": False, "canManage": True, "canShare": False, "sharedWith": [],
        "billing": {
            "kind": kind, "number": number, "invoiceId": invoice["id"], "paymentId": payment["id"] if payment else None,
            "clientId": invoice["clientId"], "clientName": client["name"],
            "amount": payment["amount"] if payment else invoice["total"],
            "balance": None if payment else invoice["balance"], "isOverdue": not payment and invoice["isOverdue"],
            "signature": {"name": signed["name"], "title": signed["title"], "at": row["signed_at"], "changed": signed["changed"]} if signed else None,
            "link": link,
        },
    }


def listing(client_ids) -> list:
    """These clients' invoices and receipts in Files as their records stand now, last exported or shared first."""
    with get_connection(snapshot=True) as conn:
        rows = conn.execute(f"""
            SELECT l.*, i.id AS owner_id, i.client_id FROM billing_files l {JOINS}
            WHERE c.id = ANY(?) AND l.deleted_at IS NULL
            ORDER BY l.updated_at DESC, i.created_seq DESC, p.created_seq DESC, l.id
        """, (list(client_ids),)).fetchall()
        links = receipt_links.working(conn, [row["payment_id"] or row["invoice_id"] for row in rows])
    records = {}
    for client_id in {row["client_id"] for row in rows}:
        wanted = [(row["owner_id"], row["payment_id"]) for row in rows if row["client_id"] == client_id]
        records.update(zip(wanted, client_delivery.billing_records(client_id, wanted) or ()))
    return [_entry(row, records[(row["owner_id"], row["payment_id"])], links.get(row["payment_id"] or row["invoice_id"]))
            for row in rows if (row["owner_id"], row["payment_id"]) in records]


def _found(conn, client_ids, file_id: str, lock: str = ""):
    return conn.execute(f"""
        SELECT l.*, i.id AS owner_id, i.client_id FROM billing_files l {JOINS}
        WHERE l.id = ? AND c.id = ANY(?) AND l.deleted_at IS NULL {lock}
    """, (file_id, list(client_ids))).fetchone()


def document(client_ids, file_id: str) -> files.FileBody | None:
    """The entry's PDF, printed from the record as it is now, with its signature."""
    with get_connection(snapshot=True) as conn:
        row = _found(conn, client_ids, file_id)
    record = row and client_delivery.billing_record(row["client_id"], row["owner_id"], row["payment_id"])
    return documents_file([record], _signature(row, record)) if record else None


def remove(client_ids, file_id: str, user: dict) -> bool:
    """Take an entry out of Files, with its signature, and stop its link. The record stays in Billing."""
    from .repository import _record_activity
    with get_connection() as conn:
        row = _found(conn, client_ids, file_id, "FOR UPDATE OF l")
        if not row:
            return False
        kind = "receipt" if row["payment_id"] else "invoice"
        record_id = row["payment_id"] or row["invoice_id"]
        number = receipt_links.receipt_number(record_id) if row["payment_id"] else record_id
        conn.execute("UPDATE billing_files SET deleted_at = ?, deleted_by = ? WHERE id = ?", (_now(), user["id"], file_id))
        receipt_links.stop_working(conn, kind, record_id, row["client_id"], number, user)
        _record_activity(conn, user["name"], f"removed {'a payment receipt' if row['payment_id'] else 'an invoice'} PDF from Files",
                         number, row["client_id"])
        return True


def add_shared(conn) -> None:
    """One time: the invoices and receipts whose share links worked before Files listed them."""
    for column in (KINDS["invoice"][0], KINDS["receipt"][0]):
        conn.execute(f"""
            INSERT INTO billing_files (id, {column}, created_by, created_by_name, created_at, updated_at)
            SELECT DISTINCT ON (l.{column}) 'BFL-' || substr(l.id, 5), l.{column}, l.created_by, l.created_by_name, l.created_at, l.created_at
            FROM receipt_links l WHERE l.{column} IS NOT NULL AND l.stopped_at IS NULL AND l.expires_at > ?
            ORDER BY l.{column}, l.created_at
            ON CONFLICT ({column}) WHERE deleted_at IS NULL DO NOTHING
        """, (_now(),))
