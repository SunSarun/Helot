"""Published task results and company-scoped client invoices and receipts."""

from datetime import datetime, timezone
from uuid import uuid4

from . import files, telegram_alerts
from .database import get_connection
from .billing_allocations import decorate_invoice


def _report(row):
    return {
        "id": row["id"], "taskId": row["task_id"], "clientId": row["client_id"],
        "taskTitle": row["task_title"], "serviceName": row["service_name"],
        "title": row["title"], "summary": row["summary"], "nextSteps": row["next_steps"],
        "authorName": row["author_name"], "publishedAt": row["published_at"],
        "fileName": row["file_name"], "fileSize": files.size_label(row["byte_size"]) if row["byte_size"] else "",
    }


def list_reports(client_id):
    with get_connection(snapshot=True) as conn:
        return [_report(row) for row in conn.execute("""
            SELECT r.* FROM task_reports r JOIN clients c ON c.id = r.client_id
            WHERE r.client_id = ? AND c.deleted_at IS NULL ORDER BY r.published_at DESC, r.id
        """, (client_id,))]


def task_report(task_id):
    with get_connection(snapshot=True) as conn:
        row = conn.execute("SELECT * FROM task_reports WHERE task_id = ?", (task_id,)).fetchone()
        return _report(row) if row else None


def publish_report(task_id, payload, user, client_ids, expected_assignee=None):
    from . import repository as db
    with get_connection() as conn:
        task = conn.execute("SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (task_id,)).fetchone()
        if not task or task["client_id"] not in client_ids or (expected_assignee is not None and task["assignee"] != expected_assignee):
            return None
        if task["status"] != "Completed":
            raise ValueError("Complete the task before sharing its report.")
        existing = conn.execute("SELECT * FROM task_reports WHERE task_id = ?", (task_id,)).fetchone()
        if existing:
            return _report(existing)
        fields = []
        for key, limit in (("title", 160), ("summary", 10000), ("nextSteps", 2000)):
            value = payload.get(key, "")
            if not isinstance(value, str) or len(value.strip()) > limit:
                raise ValueError("Check the report fields and their lengths.")
            fields.append(value.strip())
        if not fields[0] or not fields[1]:
            raise ValueError("Enter a report title and a summary of the completed work.")
        attachment = db._attachment(payload)
        stored = files.claim(conn, attachment) if attachment else None
        report_id = f"RPT-{uuid4().hex}"
        stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
        conn.execute("""
            INSERT INTO task_reports
            (id, task_id, client_id, task_title, service_name, title, summary, next_steps,
             published_by, author_name, published_at, file_name, file_key, byte_size)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (report_id, task_id, task["client_id"], task["title"], task["service_name"], *fields,
              user["id"], user["name"], stamp, stored.name if stored else "", stored.key if stored else "", stored.size if stored else 0))
        db._record_activity(conn, user["name"], "shared a completed-task report", task["client_name"], task["client_id"])
        telegram_alerts.company(conn, task["client_id"], "report_shared", "/portal/reports", report=fields[0])
        return _report(conn.execute("SELECT * FROM task_reports WHERE id = ?", (report_id,)).fetchone())


def report_attachment(report_id, client_ids):
    with get_connection(snapshot=True) as conn:
        row = conn.execute("""
            SELECT r.* FROM task_reports r JOIN clients c ON c.id = r.client_id
            WHERE r.id = ? AND c.deleted_at IS NULL
        """, (report_id,)).fetchone()
        if not row or row["client_id"] not in client_ids or not row["file_key"]:
            return None
        return files.body(row["file_name"], row["file_key"], None)


def list_invoices(client_id, only=None):
    """The company's issued invoices with their lines and payments, newest first; just the IDs in ``only`` when given."""
    from .repository import parse_date, today
    with get_connection(snapshot=True) as conn:
        result = []
        found = conn.execute("""
            SELECT i.* FROM invoices i JOIN clients c ON c.id = i.client_id
            WHERE i.client_id = ? AND (?::text[] IS NULL OR i.id = ANY(?))
              AND i.status <> 'Draft' AND i.deleted_at IS NULL AND c.deleted_at IS NULL
            ORDER BY i.created_seq DESC
        """, (client_id, only, only)).fetchall()
        ids = [inv["id"] for inv in found]
        lines_of, payments_of = {}, {}
        for line in conn.execute("SELECT id, invoice_id, description, amount FROM invoice_lines WHERE invoice_id = ANY(?) ORDER BY position", (ids,)):
            lines_of.setdefault(line["invoice_id"], []).append(line)
        # Position 0 is the payment recorded last.
        for position, payment in enumerate(conn.execute("SELECT * FROM payments WHERE invoice_id = ANY(?) ORDER BY created_seq DESC", (ids,))):
            payments_of.setdefault(payment["invoice_id"], []).append({**payment, "position": position})
        for inv in found:
            lines = [{"id": line["id"], "description": line["description"], "amount": float(line["amount"])} for line in lines_of.get(inv["id"], ())]
            payments = [{
                "id": p["id"], "date": p["date"], "amount": float(p["amount"]), "method": p["method"],
                "reference": p["reference"], "paymentType": p["payment_type"], "isPreview": bool(p["is_preview"]),
                "receiptNumber": f"RCT-{p['id'].removeprefix('PAY-')}", "batchId": p["batch_id"], "position": p["position"],
            } for p in payments_of.get(inv["id"], ())]
            result.append(decorate_invoice({
                "id": inv["id"], "clientName": inv["client_name"], "clientId": inv["client_id"],
                "serviceName": inv["service_name"], "issuedFullDate": inv["issued_full_date"], "dueFullDate": inv["due_full_date"],
                "status": ("Partial" if inv["paid_amount"] else "Unpaid") if inv["status"] == "Overdue" else inv["status"],
                "subtotal": float(inv["subtotal"] if inv["subtotal"] is not None else inv["total"]),
                "vatRate": float(inv["vat_rate"]), "vatAmount": float(inv["vat_amount"]),
                "total": float(inv["total"]), "paidAmount": float(inv["paid_amount"]), "balance": float(inv["balance"]),
                "isOverdue": bool(inv["balance"] > 0 and (due := parse_date(inv["due_full_date"])) and due < today()),
                "lines": lines or [{"description": inv["service_name"], "amount": float(inv["total"])}], "payments": payments,
            }))
        return result


def invoice_client(invoice_id):
    """The client of an issued invoice, or None."""
    with get_connection(snapshot=True) as conn:
        row = conn.execute(
            "SELECT client_id FROM invoices WHERE id = ? AND status <> 'Draft' AND deleted_at IS NULL", (invoice_id,)).fetchone()
        return row["client_id"] if row else None


def billing_records(client_id, wanted):
    """(invoice, payment, company) for each (invoice ID, payment ID or None) in ``wanted``, or None if any is missing.

    The payment is None for the invoice itself. Both the portal and billing staff print
    invoices and receipts from this (crm/billing_documents.py).
    """
    from .billing_documents import company
    client = company(client_id)
    invoices = {inv["id"]: inv for inv in list_invoices(client_id, sorted({pair[0] for pair in wanted}))} if client else {}
    records = []
    for invoice_id, payment_id in wanted:
        invoice = invoices.get(invoice_id)
        payment = next((item for item in invoice["payments"] if item["id"] == payment_id), None) if invoice and payment_id else None
        if not invoice or (payment_id and not payment):
            return None
        records.append((invoice, payment, client))
    return records


def billing_record(client_id, invoice_id, payment_id=None):
    """The one record of ``billing_records`` for an invoice, or for one of its payments, or None."""
    records = billing_records(client_id, [(invoice_id, payment_id)])
    return records[0] if records else None
