"""Invoices and payment receipts as PDF documents.

``document_assets/billing.html`` lays out both documents and crm/printing.py prints them, with
the Shalom Solution logo and the client's own logo when it has one.
"""
from __future__ import annotations

from datetime import datetime

from . import files, signatures
from .database import get_connection
from .printing import PDF, cents as _cents, day, our_logo, print_pdf, templates

# Invoices and receipts one PDF can hold; each takes a moment to print.
MAX_DOCUMENTS = 30


def company(client_id: str) -> dict | None:
    """The client as printed on its documents, or None when it is unknown or deleted."""
    with get_connection(snapshot=True) as conn:
        row = conn.execute("""
            SELECT c.code, c.company_name, c.tax_vat_tin, c.address, l.image_data
            FROM clients c LEFT JOIN client_logos l ON l.client_id = c.id
            WHERE c.id = ? AND c.deleted_at IS NULL
        """, (client_id,)).fetchone()
    if not row:
        return None
    return {
        "name": row["company_name"], "code": row["code"],
        "taxVatTin": (row["tax_vat_tin"] or "").strip(), "address": (row["address"] or "").strip(),
        # Logos are stored as WebP that crm/photos.py made, never as the uploaded file.
        "logo": f"data:image/webp;base64,{row['image_data']}" if row["image_data"] else "",
    }


def receipt_figures(invoice: dict, payment: dict) -> dict:
    """The invoice when this payment was recorded, and today.

    Payments arrive newest first and apply in record order (crm/billing_allocations.py). Paid
    amounts recorded before payment rows existed count as paid before every payment.
    """
    payments = invoice["payments"]
    index = next(position for position, item in enumerate(payments) if item["id"] == payment["id"])
    opening = max(_cents(invoice["paidAmount"]) - sum(_cents(item["amount"]) for item in payments), 0)
    before = opening + sum(_cents(item["amount"]) for item in payments[index + 1:])
    after = max(_cents(invoice["total"]) - before - _cents(payment["amount"]), 0)
    return {"paidBefore": before / 100, "balanceAfter": after / 100, "balanceToday": _cents(invoice["balance"]) / 100}


def render_html(invoice: dict, client: dict, payment: dict | None = None, signature: dict | None = None) -> str:
    """The document as HTML: a receipt for ``payment``, otherwise the invoice."""
    from .repository import TZ
    now = datetime.now(TZ)
    receipt = payment is not None
    return templates().get_template("billing.html").render(
        kind="receipt" if receipt else "invoice",
        title="Payment receipt" if receipt else "Invoice",
        number=payment["receiptNumber"] if receipt else invoice["id"],
        our_logo=our_logo(), company=client, invoice=invoice, payment=payment,
        allocations=[item for item in payment["allocations"] if _cents(item["amount"])] if receipt else [],
        figures=receipt_figures(invoice, payment) if receipt else None,
        signature=signatures.printed(signature),
        today=day(now.date().isoformat()),
        generated=f"{day(now.date().isoformat())} at {now:%H:%M} (Cambodia time)",
    )


def documents_file(records: list[tuple], signature: dict | None = None) -> files.FileBody:
    """One or several (invoice, payment or None, company) records as one PDF, each signed when ``signature`` is given."""
    pdf = print_pdf(*(render_html(invoice, client, payment, signature) for invoice, payment, client in records))
    invoice, payment, _ = records[0]
    name = payment["receiptNumber"] if payment else invoice["id"]
    if len(records) > 1:
        from .repository import TZ
        name = f"helot-billing-{datetime.now(TZ).date().isoformat()}"
    return files.FileBody(f"{name}{'-signed' if signature else ''}.pdf", content=pdf, content_type=PDF)
