import { dateKey } from './dates';

// An issued invoice or one payment's receipt, as the staff document windows need it: which PDF to
// print, whose it is, and its API path for a share link.
export const invoiceDocument = (invoice) => ({
  kind: 'invoice', key: invoice.id, invoiceId: invoice.id, number: invoice.id,
  clientId: invoice.clientId, clientName: invoice.clientName,
  amount: invoice.balance > 0 ? invoice.balance : invoice.total,
  basePath: `/invoices/${invoice.id}/document`,
});

export const receiptDocument = (invoice, payment) => ({
  kind: 'receipt', key: payment.id, invoiceId: invoice.id, paymentId: payment.id, number: payment.receiptNumber,
  clientId: invoice.clientId, clientName: invoice.clientName, amount: payment.amount,
  basePath: `/invoices/${invoice.id}/receipts/${payment.id}`,
});

// The same for an invoice or receipt listed in Files (GET /api/drive).
export const savedDocument = ({ billing }) => ({
  kind: billing.kind, key: billing.paymentId || billing.invoiceId, invoiceId: billing.invoiceId, paymentId: billing.paymentId || undefined,
  number: billing.number, clientId: billing.clientId, clientName: billing.clientName, amount: billing.balance || billing.amount,
  basePath: billing.paymentId ? `/invoices/${billing.invoiceId}/receipts/${billing.paymentId}` : `/invoices/${billing.invoiceId}/document`,
});

// Every payment of these invoices with its invoice, newest first; on the same day, the one recorded last first.
export const receiptRows = (invoices) => invoices
  .flatMap((invoice) => invoice.payments.map((payment) => ({ id: payment.id, invoice, payment })))
  .sort((a, b) => (dateKey(b.payment.date) || '').localeCompare(dateKey(a.payment.date) || '') || a.payment.position - b.payment.position);

// The address of a share link: pages/SharedDocumentPage.jsx opens it.
export const linkUrl = (kind, link) => `${window.location.origin}/${kind}/${link.token}`;

// One PDF, or one round of links, holds at most this many (crm/billing_documents.py).
export const MAX_DOCUMENTS = 30;
