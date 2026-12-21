import { dateKey, todayKey } from './dates';

// Whole calendar days since the due date; a negative number means it is still ahead.
// todayKey uses Cambodia time, and UTC date arithmetic avoids browser time-zone drift.
export function daysPastDue(invoice, today = todayKey()) {
  const due = dateKey(invoice.dueFullDate);
  const timestamp = due ? Date.parse(due) : NaN;
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== due) return null;
  const days = Math.round((Date.parse(today) - timestamp) / 86_400_000);
  return Number.isFinite(days) ? days : null;
}

// One row per client that needs to pay: an open balance on an issued invoice, or completed
// services that are not billed yet. Amounts are kept in cents.
export function clientsToCollect(invoices, unbilledServices) {
  const rows = new Map();
  const row = (clientId, clientName) => {
    if (!rows.has(clientId)) {
      rows.set(clientId, {
        clientId, clientName, unbilledCents: 0, unbilled: [], openInvoices: [], balanceCents: 0,
        oldestDays: 0,
      });
    }
    return rows.get(clientId);
  };
  const today = todayKey();
  for (const invoice of invoices) {
    if (invoice.status === 'Draft' || !(invoice.balance > 0)) continue;
    const item = row(invoice.clientId, invoice.clientName);
    const cents = Math.round(invoice.balance * 100);
    const days = daysPastDue(invoice, today);
    item.openInvoices.push({ ...invoice, days });
    item.balanceCents += cents;
    item.oldestDays = Math.max(item.oldestDays, days ?? 0);
  }
  for (const service of unbilledServices) {
    const item = row(service.clientId, service.clientName);
    item.unbilled.push(service);
    item.unbilledCents += Math.round(service.fee * 100);
  }
  for (const item of rows.values()) item.openInvoices.sort((a, b) => (b.days ?? -Infinity) - (a.days ?? -Infinity) || a.id.localeCompare(b.id));
  return [...rows.values()].sort((a, b) => b.oldestDays - a.oldestDays || b.balanceCents - a.balanceCents || b.unbilledCents - a.unbilledCents);
}

// A company's issued invoices with money still owed, in the order one combined payment pays
// them: earliest due date first, undated last, then invoice number (the server uses the same).
export function openInvoicesOf(invoices, clientId) {
  const key = (invoice) => dateKey(invoice.dueFullDate) || '9999-12-31';
  return invoices
    .filter((invoice) => invoice.clientId === clientId && invoice.status !== 'Draft' && invoice.balance > 0)
    .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// How a payment (in cents) spreads over those invoices: each takes what it owes until the money runs out.
export function combinedPlan(openInvoices, amountCents) {
  let remaining = amountCents;
  return openInvoices.flatMap((invoice) => {
    const balance = Math.round(invoice.balance * 100);
    const applied = Math.min(balance, Math.max(remaining, 0));
    remaining -= applied;
    return applied > 0 ? [{ id: invoice.id, amount: applied / 100, balanceAfter: (balance - applied) / 100 }] : [];
  });
}
