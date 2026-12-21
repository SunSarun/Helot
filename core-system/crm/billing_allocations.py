"""Exact service balances and receipt allocations from an immutable invoice ledger."""

from decimal import Decimal, ROUND_HALF_UP


def _cents(value):
    return int((Decimal(str(value)) * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def _line_totals(lines, total, vat):
    base = [_cents(line["amount"]) for line in lines]
    subtotal = sum(base)
    tax = _cents(vat)
    if any(value < 0 for value in base) or tax < 0 or subtotal + tax != _cents(total):
        raise ValueError("Invoice line totals need review before applying payments.")
    taxes = [0] * len(lines)
    if tax and subtotal:
        taxes = [value * tax // subtotal for value in base]
        remaining = tax - sum(taxes)
        order = sorted(range(len(lines)), key=lambda index: (-(base[index] * tax % subtotal), index))
        for index in order[:remaining]:
            taxes[index] += 1
    return [value + taxes[index] for index, value in enumerate(base)], taxes


def _allocate(totals, paid):
    applied = [0] * len(totals)
    # Stable ties use the original invoice position. A partially paid line stays smallest.
    for index in sorted(range(len(totals)), key=lambda index: (totals[index], index)):
        applied[index] = min(totals[index], paid)
        paid -= applied[index]
    return applied


def decorate_invoice(invoice):
    """Add balances without changing issued line amounts or stored payment records.

    Payment arrays arrive newest first in both APIs. Receipts allocate in record order,
    even when the payment's entered date is earlier than another payment's date.
    """
    lines = invoice["lines"]
    totals, taxes = _line_totals(lines, invoice["total"], invoice["vatAmount"])
    paid = _cents(invoice["paidAmount"])
    if not 0 <= paid <= sum(totals):
        raise ValueError("Invoice payments need review before applying payments.")
    applied = _allocate(totals, paid)
    details = []
    for index, line in enumerate(lines):
        balance = totals[index] - applied[index]
        details.append({**line, "id": line.get("id") or f"{invoice['id']}-line-{index + 1}",
                        "total": totals[index] / 100, "vatAmount": taxes[index] / 100,
                        "paidAmount": applied[index] / 100, "balance": balance / 100,
                        "status": "Paid" if not balance else "Partial" if applied[index] else "Unpaid"})
    payments = invoice["payments"]
    recorded = [_cents(payment["amount"]) for payment in payments]
    if any(amount < 0 for amount in recorded) or sum(recorded) > paid:
        raise ValueError("Invoice payments need review before applying payments.")
    paid_before = paid - sum(recorded)
    decorated = {}
    for payment in reversed(payments):
        before = _allocate(totals, paid_before)
        paid_before += _cents(payment["amount"])
        after = _allocate(totals, paid_before)
        allocations = [{"lineId": details[index]["id"], "description": details[index]["description"],
                        "amount": (after[index] - before[index]) / 100,
                        "balanceAfter": (totals[index] - after[index]) / 100}
                       for index in range(len(lines)) if after[index] > before[index]]
        decorated[payment["id"]] = {**payment, "allocations": allocations}
    return {**invoice, "lines": details, "payments": [decorated[payment["id"]] for payment in payments]}
