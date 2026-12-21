"""Financial invariants for combined-service invoices and receipt allocation."""

import unittest

from crm.billing_allocations import decorate_invoice


def bill(amounts, paid=0, payments=(), vat=0):
    return decorate_invoice({
        "id": "INV-TEST", "lines": [{"description": f"Service {i}", "amount": value} for i, value in enumerate(amounts)],
        "total": round(sum(amounts) + vat, 2), "vatAmount": vat, "paidAmount": paid,
        "payments": [{"id": str(i), "amount": amount} for i, amount in reversed(list(enumerate(payments)))],
    })


class BillingAllocationsTest(unittest.TestCase):
    def test_smallest_first_leaves_only_remaining_services(self):
        invoice = bill([300, 100, 200], 250, [250])
        self.assertEqual([line["paidAmount"] for line in invoice["lines"]], [0, 100, 150])
        self.assertEqual([line["balance"] for line in invoice["lines"]], [300, 0, 50])
        self.assertEqual([line["status"] for line in invoice["lines"]], ["Unpaid", "Paid", "Partial"])
        self.assertEqual([line["amount"] for line in invoice["lines"]], [300, 100, 200])
        self.assertEqual(sum(item["amount"] for item in invoice["payments"][0]["allocations"]), 250)

    def test_receipts_keep_their_original_allocation_after_later_payments(self):
        before = bill([100, 200, 300], 250, [250])
        after = bill([100, 200, 300], 600, [250, 50, 300])
        self.assertEqual(before["payments"][0], after["payments"][-1])
        self.assertEqual(after["payments"][1]["allocations"], [{"lineId": "INV-TEST-line-2", "description": "Service 1", "amount": 50, "balanceAfter": 0}])
        self.assertTrue(all(line["status"] == "Paid" and line["balance"] == 0 for line in after["lines"]))

    def test_ties_use_original_line_order_and_keep_legacy_opening_credit(self):
        invoice = bill([100, 100, 100], 150, [25])
        self.assertEqual([line["paidAmount"] for line in invoice["lines"]], [100, 50, 0])
        self.assertEqual(invoice["payments"][0]["allocations"], [{"lineId": "INV-TEST-line-2", "description": "Service 1", "amount": 25, "balanceAfter": 50}])

    def test_vat_remainders_and_payments_reconcile_in_whole_cents(self):
        # One cent of VAT is allocated to the largest fractional share, with stable ties.
        small = bill([0.03, 0.03, 0.04], 0.04, [0.04], vat=0.01)
        self.assertEqual([line["total"] for line in small["lines"]], [0.03, 0.03, 0.05])
        self.assertEqual([line["paidAmount"] for line in small["lines"]], [0.03, 0.01, 0])
        for paid_cents in range(112):
            invoice = bill([0.29, 0.33, 0.39], paid_cents / 100, [paid_cents / 100] if paid_cents else [], vat=0.10)
            self.assertEqual(sum(round(line["total"] * 100) for line in invoice["lines"]), 111)
            self.assertEqual(sum(round(line["paidAmount"] * 100) for line in invoice["lines"]), paid_cents)
            self.assertEqual(sum(round(line["balance"] * 100) for line in invoice["lines"]), 111 - paid_cents)

    def test_invalid_totals_and_overpaid_ledger_are_rejected(self):
        with self.assertRaises(ValueError):
            bill([10], 11)
        with self.assertRaises(ValueError):
            bill([10], 5, [6])
        with self.assertRaises(ValueError):
            decorate_invoice({"id": "BAD", "lines": [{"amount": 10}], "total": 12, "vatAmount": 0, "paidAmount": 0, "payments": []})


if __name__ == "__main__":
    unittest.main()
