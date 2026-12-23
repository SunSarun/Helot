import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, X } from 'lucide-react';
import companyLogo from '../../assets/logo.webp';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { todayKey } from '../../lib/dates';
import { formatMoney, fromCents, toCents, validAmount } from '../../lib/money';
import { Modal, PrimaryButton, SecondaryButton } from '../ui/Primitives';
import InvoiceDue from '../ui/InvoiceDue';
import InvoiceServices, { PaymentAllocationPreview, PaymentAllocations } from '../ui/InvoiceServices';
import { StaffDocumentActions } from '../billing/DocumentActions';
import { invoiceDocument, receiptDocument } from '../../lib/billingDocuments';
import { combinedPlan, openInvoicesOf } from '../../lib/receivables';

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-xl text-ink placeholder-placeholder focus:bg-surface focus:border-brand-border/40 outline-none transition-all';
const labelClass = 'block text-xs font-semibold text-body mb-1.5';
const VAT_PERCENT = 10;
// Matches the server: VAT is rounded half up to the cent.
const vatCents = (subtotalCents) => Math.round((subtotalCents * VAT_PERCENT) / 100);

function Totals({ subtotal, vat, total, children }) {
  const { t } = useLanguage();
  return (
    <dl className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
      <div className="flex justify-between gap-4"><dt className="text-muted">{t('Subtotal')}</dt><dd className="tabular-nums text-ink">{formatMoney(subtotal)}</dd></div>
      {vat > 0 && <div className="flex justify-between gap-4"><dt className="text-muted">{t`VAT (${VAT_PERCENT}%)`}</dt><dd className="tabular-nums text-ink">{formatMoney(vat)}</dd></div>}
      <div className="flex justify-between gap-4 border-t border-line pt-1.5 font-bold"><dt className="text-ink">{t('Total')}</dt><dd className="tabular-nums text-ink">{formatMoney(total)}</dd></div>
      {children}
    </dl>
  );
}

// Builds one bill from a client's completed services that are not billed yet, plus any
// extra lines. The server checks every line again and bills each service completion once.
export function CreateBillModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, unbilledServices, addInvoice, saving } = useCrm();
  const ready = new Set(unbilledServices.map((item) => item.clientId));
  const sortedClients = [...clients].sort((a, b) => Number(ready.has(b.id)) - Number(ready.has(a.id)) || a.companyName.localeCompare(b.companyName));
  const [clientId, setClientId] = useState(modalState.payload?.clientId || sortedClients[0]?.id || '');
  const [skipped, setSkipped] = useState(() => new Set());
  const [amounts, setAmounts] = useState({});
  const [extras, setExtras] = useState([]);
  const [vat, setVat] = useState(false);
  const [dueDate, setDueDate] = useState(todayKey(15));

  const services = unbilledServices.filter((item) => item.clientId === clientId);
  const amountOf = (service) => amounts[service.id] ?? (service.fee ? String(service.fee) : '');
  const chosen = services.filter((service) => !skipped.has(service.id));
  const lines = [
    ...chosen.map((service) => ({ engagementId: service.id, amount: amountOf(service) })),
    ...extras.map(({ description, amount }) => ({ description: description.trim(), amount })),
  ];
  const linesValid = lines.length > 0 && lines.every((line) => validAmount(line.amount) && (line.engagementId || line.description));
  const subtotalCents = lines.reduce((sum, line) => sum + (validAmount(line.amount) ? toCents(line.amount) : 0), 0);
  const taxCents = vat ? vatCents(subtotalCents) : 0;
  const valid = linesValid && dueDate >= todayKey();

  const toggle = (id) => setSkipped((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const setExtra = (key, change) => setExtras((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));

  async function submit(event) {
    event.preventDefault();
    if (!valid) return;
    const payload = { clientId, vat, dueDate, lines: lines.map((line) => ({ ...line, amount: Number(line.amount) })) };
    if (await addInvoice(payload)) closeModal();
  }

  return (
    <Modal open onClose={closeModal} maxWidth="max-w-2xl" title={t('Create bill')}
      subtitle={t('Sum the completed services that are not billed yet into one invoice.')}>
      <form onSubmit={submit} className="space-y-5">
        <div>
          <label className={labelClass} htmlFor="bill-client">{t('Client *')}</label>
          <select id="bill-client" className={inputClass} value={clientId} onChange={(event) => setClientId(event.target.value)}>
            {sortedClients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.companyName}{ready.has(client.id) ? ` — ${t('ready to bill')}` : ''}
              </option>
            ))}
          </select>
        </div>

        <section aria-labelledby="bill-services">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 id="bill-services" className="text-xs font-semibold text-body">{t('Completed services not billed yet')}</h3>
            {services.length > 0 && <div className="flex items-center gap-3 text-xs font-semibold text-brand-text">
              <span>{t`${chosen.length} of ${services.length} selected`}</span>
              <button type="button" onClick={() => setSkipped(new Set())} className="hover:underline">{t('Select all')}</button>
              <button type="button" onClick={() => setSkipped(new Set(services.map((service) => service.id)))} className="hover:underline">{t('Clear selection')}</button>
            </div>}
          </div>
          {services.length ? (
            <ul className="divide-y divide-line-soft rounded-xl border border-line">
              {services.map((service) => {
                const on = !skipped.has(service.id);
                return (
                  <li key={service.id} className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                    <input id={`bill-${service.id}`} type="checkbox" checked={on} onChange={() => toggle(service.id)} className="h-4 w-4 accent-brand" />
                    <label htmlFor={`bill-${service.id}`} className="min-w-0 flex-1 cursor-pointer">
                      <span className="block text-sm font-semibold text-ink">{t(service.serviceName)}</span>
                      <span className="block text-[11px] text-muted">{t`Completed ${service.completedDate}`} · {t(service.cycleLabel)}</span>
                      {service.billedBefore && (
                        <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-warning">
                          <AlertTriangle size={12} aria-hidden="true" />{t`Billed before on ${service.billedBefore}. Check before billing again.`}
                        </span>
                      )}
                    </label>
                    <input type="number" min="0.01" step="0.01" inputMode="decimal" disabled={!on} aria-label={t`Amount for ${t(service.serviceName)}`}
                      placeholder={t('Amount')} className={`${inputClass} w-32! text-right tabular-nums`}
                      value={amountOf(service)} onChange={(event) => setAmounts({ ...amounts, [service.id]: event.target.value })} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl bg-canvas px-3.5 py-3 text-xs text-muted">
              {t('No completed services are waiting for this client. Add a line below to bill other work.')}
            </p>
          )}
        </section>

        <section aria-label={t('Extra lines')} className="space-y-2">
          {extras.map((item) => (
            <div key={item.key} className="flex items-center gap-2">
              <input aria-label={t('Description')} placeholder={t('Description, e.g. courier fees')} maxLength={200} className={inputClass}
                value={item.description} onChange={(event) => setExtra(item.key, { description: event.target.value })} />
              <input type="number" min="0.01" step="0.01" inputMode="decimal" aria-label={t('Amount')} placeholder={t('Amount')}
                className={`${inputClass} w-32! shrink-0 text-right tabular-nums`} value={item.amount} onChange={(event) => setExtra(item.key, { amount: event.target.value })} />
              <button type="button" aria-label={t('Remove line')} onClick={() => setExtras((list) => list.filter(({ key }) => key !== item.key))}
                className="shrink-0 rounded-lg p-2 text-muted hover:bg-brand-soft"><X size={15} /></button>
            </div>
          ))}
          <button type="button" onClick={() => setExtras((list) => [...list, { key: crypto.randomUUID(), description: '', amount: '' }])}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-text hover:underline cursor-pointer">
            <Plus size={14} aria-hidden="true" />{t('Add a line')}
          </button>
        </section>

        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input type="checkbox" checked={vat} onChange={(event) => setVat(event.target.checked)} className="h-4 w-4 accent-brand" />
              {t`Add ${VAT_PERCENT}% VAT`}
            </label>
            <div>
              <label className={labelClass} htmlFor="bill-due">{t('Due date')}</label>
              <input id="bill-due" type="date" min={todayKey()} required className={inputClass} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </div>
          </div>
          <Totals subtotal={fromCents(subtotalCents)} vat={fromCents(taxCents)} total={fromCents(subtotalCents + taxCents)} />
        </div>

        {!linesValid && lines.length > 0 && <p className="text-xs font-semibold text-danger">{t('Enter an amount for each line, and a description for extra lines.')}</p>}
        <div className="flex justify-end gap-2.5">
          <SecondaryButton onClick={closeModal}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={!valid || saving}>{t('Issue bill')}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

const PAYMENT_TYPE_LABEL = { Full: 'Full payment', Partial: 'Partial payment' };

// Full or partial payment, method and date. `preview` shows where the money goes once valid.
function PaymentForm({ balance, fullHint, onSubmit, preview }) {
  const { t } = useLanguage();
  const { closeModal, saving } = useCrm();
  const [paymentType, setPaymentType] = useState('Full');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('ABA Bank Transfer');
  const [date, setDate] = useState(todayKey());
  const balanceCents = toCents(balance);
  const partialValid = validAmount(amount) && toCents(amount) < balanceCents;
  const valid = (paymentType === 'Full' || partialValid) && date && date <= todayKey();

  async function submit(event) {
    event.preventDefault();
    if (!valid) return;
    const payment = { paymentType, method, date, ...(paymentType === 'Partial' ? { amount: Number(amount) } : {}) };
    if (await onSubmit(payment)) closeModal();
  }

  return (
    <form onSubmit={submit} className="space-y-4 border-t border-line pt-4">
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-ink">{t('Record payment')}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {['Full', 'Partial'].map((type) => (
            <label key={type} className={`cursor-pointer rounded-xl border px-3.5 py-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
              paymentType === type ? 'border-brand-border bg-brand-soft' : 'border-line hover:bg-inset'}`}>
              <input type="radio" name="payment-type" value={type} checked={paymentType === type} onChange={() => setPaymentType(type)} className="sr-only" />
              <span className="block font-semibold text-ink">{t(PAYMENT_TYPE_LABEL[type])}</span>
              <span className="block text-[11px] text-muted">{type === 'Full' ? fullHint : t('Part of the balance; the rest stays open')}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className={labelClass} htmlFor="payment-amount">{t('Amount (USD)')}</label>
          {paymentType === 'Full' ? (
            <input id="payment-amount" readOnly className={`${inputClass} tabular-nums`} value={formatMoney(balance)} />
          ) : (
            <input id="payment-amount" type="number" min="0.01" step="0.01" max={fromCents(balanceCents - 1)} required inputMode="decimal"
              className={`${inputClass} tabular-nums`} value={amount} onChange={(event) => setAmount(event.target.value)} />
          )}
        </div>
        <div>
          <label className={labelClass} htmlFor="payment-method">{t('Payment method')}</label>
          <select id="payment-method" className={inputClass} value={method} onChange={(event) => setMethod(event.target.value)}>
            <option value="ABA Bank Transfer">{t('ABA Bank Transfer')}</option>
            <option value="ACLEDA Transfer">{t('ACLEDA Transfer')}</option>
            <option value="Bank Wire">{t('Bank Wire')}</option>
            <option value="Cash">{t('Cash')}</option>
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="payment-date">{t('Payment date')}</label>
          <input id="payment-date" type="date" max={todayKey()} required className={inputClass} value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
      </div>
      {paymentType === 'Partial' && amount !== '' && !partialValid && (
        <p className="text-xs font-semibold text-danger">{t('A partial payment must be more than zero and less than the balance.')}</p>
      )}
      {valid && preview(paymentType === 'Full' ? balance : amount)}
      <div className="flex justify-end gap-2.5">
        <SecondaryButton onClick={closeModal}>{t('Close')}</SecondaryButton>
        <PrimaryButton type="submit" disabled={!valid || saving}>{t('Record payment')}</PrimaryButton>
      </div>
    </form>
  );
}

function BilledTo({ clientName, children }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft pb-4">
      <div className="flex items-center gap-2.5">
        <img src={companyLogo} alt="Shalom Solution Co., Ltd" className="h-9 w-9 object-contain" />
        <div>
          <p className="text-xs font-bold text-ink">Shalom Solution Co., Ltd</p>
          <p className="text-[11px] text-muted">{t`Billed to ${clientName}`}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-[11px]">{children}</dl>
    </div>
  );
}

// A payment made across several invoices at once: the same batch on every invoice it reached.
function CombinedPaymentNote({ payment }) {
  const { t } = useLanguage();
  const { invoices } = useCrm();
  if (!payment.batchId) return null;
  const parts = invoices.flatMap((invoice) => invoice.payments
    .filter((item) => item.batchId === payment.batchId)
    .map((item) => ({ invoiceId: invoice.id, amount: item.amount })));
  if (parts.length < 2) return null;
  const total = parts.reduce((sum, item) => sum + toCents(item.amount), 0);
  return (
    <p className="mt-2 border-t border-line pt-2 text-xs text-muted">
      {t`Part of one ${formatMoney(fromCents(total))} payment across ${parts.map((item) => item.invoiceId).join(', ')}`}
    </p>
  );
}

// The invoice as the client would read it, with its payments and the payment form.
export function RecordPaymentModal() {
  const { t, formatDate } = useLanguage();
  const { modalState, closeModal, invoices, recordPayment } = useCrm();
  const inv = invoices.find((item) => item.id === modalState.payload?.invoiceId) || modalState.payload;
  if (!inv) return null;

  return (
    <Modal open onClose={closeModal} maxWidth="max-w-2xl" title={t`Invoice ${inv.id}`} subtitle={inv.clientName}>
      <div className="space-y-5">
        <BilledTo clientName={inv.clientName}>
          <dt className="text-muted">{t('Issued')}</dt><dd className="text-right font-semibold text-ink">{formatDate(inv.issuedFullDate)}</dd>
          <dt className="text-muted">{t('Due')}</dt><dd className="text-right"><InvoiceDue invoice={inv} /></dd>
          <dt className="text-muted">{t('Status')}</dt><dd className="text-right font-semibold text-brand-text">{t(inv.status)}{inv.isOverdue ? ` · ${t('Overdue')}` : ''}</dd>
        </BilledTo>
        {inv.status !== 'Draft' && (
          <div className="-mt-2 flex flex-wrap justify-end gap-2">
            <StaffDocumentActions compact document={invoiceDocument(inv)} />
          </div>
        )}

        <InvoiceServices invoice={inv} />
        <Totals subtotal={inv.subtotal} vat={inv.vatAmount} total={inv.total}>
          <div className="flex justify-between gap-4"><dt className="text-muted">{t('Paid')}</dt><dd className="tabular-nums text-success">{formatMoney(inv.paidAmount)}</dd></div>
          <div className="flex justify-between gap-4 font-bold"><dt className="text-ink">{t('Balance due')}</dt><dd className="tabular-nums text-danger">{formatMoney(inv.balance)}</dd></div>
        </Totals>

        <div>
          <p className="mb-2 text-xs font-semibold text-body">{t('Payment history')}</p>
          {inv.payments.length === 0 ? (
            <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-xs text-faint">{t('No payments recorded yet.')}</p>
          ) : (
            <ul className="space-y-2">
              {inv.payments.map((payment) => (
                <li key={payment.id} className="rounded-xl border border-line px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-ink">
                        {formatMoney(payment.amount)}
                        {payment.paymentType && <span className="ml-1.5 font-medium text-muted">· {t(PAYMENT_TYPE_LABEL[payment.paymentType])}</span>}
                      </p>
                      <p className="text-muted">{t(payment.method)} • {payment.reference}</p>
                      {payment.isPreview && <p className="mt-1 text-warning">{t('Preview payment — no money charged')}</p>}
                    </div>
                  </div>
                  <span className="font-medium text-muted">{formatDate(payment.date)}</span>
                  </div>
                  <PaymentAllocations payment={payment} />
                  <CombinedPaymentNote payment={payment} />
                  <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2">
                    <span className="mr-auto min-w-0 break-all font-medium text-muted">{payment.receiptNumber}</span>
                    <StaffDocumentActions compact document={receiptDocument(inv, payment)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {inv.balance > 0 ? (
          <PaymentForm balance={inv.balance} fullHint={t`Settles the balance of ${formatMoney(inv.balance)}`}
            onSubmit={(payment) => recordPayment(inv.id, payment)}
            preview={(amount) => <PaymentAllocationPreview invoice={inv} amount={amount} />} />
        ) : (
          <div className="flex justify-end"><SecondaryButton onClick={closeModal}>{t('Close')}</SecondaryButton></div>
        )}
      </div>
    </Modal>
  );
}

// A company's open invoices read as a single bill: tick one, some or all of them and pay those with
// one payment. The issued invoices are not changed: the money goes to the invoice due soonest first,
// and each invoice keeps its own number, lines and receipt.
export function CombinedPaymentModal() {
  const { t, formatDate } = useLanguage();
  const { modalState, closeModal, openModal, invoices, clients, recordPayment, recordClientPayment } = useCrm();
  const [skipped, setSkipped] = useState(() => new Set());
  const clientId = modalState.payload?.clientId;
  const open = openInvoicesOf(invoices, clientId);
  const clientName = open[0]?.clientName || clients.find((item) => item.id === clientId)?.companyName || '';
  const chosen = open.filter((invoice) => !skipped.has(invoice.id));
  const toggle = (id) => setSkipped((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const cents = (pick) => chosen.reduce((sum, invoice) => sum + toCents(pick(invoice)), 0);
  const balance = fromCents(cents((invoice) => invoice.balance));
  const lines = chosen.flatMap((invoice) => invoice.lines.filter((line) => line.balance > 0).map((line) => ({ ...line, invoiceId: invoice.id })));

  if (open.length < 2) {
    return (
      <Modal open onClose={closeModal} maxWidth="max-w-md" title={t('Combined invoice')} subtitle={clientName}>
        <p className="text-sm text-body">{open.length ? t('Only one invoice is open for this company now.') : t('All invoices for this company are paid.')}</p>
        <div className="mt-5 flex justify-end gap-2.5">
          <SecondaryButton onClick={closeModal}>{t('Close')}</SecondaryButton>
          {open.length === 1 && <PrimaryButton onClick={() => openModal('recordPayment', { invoiceId: open[0].id })}>{t('Open invoice')}</PrimaryButton>}
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={closeModal} maxWidth="max-w-2xl" title={t('Combined invoice')} subtitle={clientName}>
      <div className="space-y-5">
        <BilledTo clientName={clientName}>
          <dt className="text-muted">{t('Invoices')}</dt><dd className="text-right font-semibold text-ink">{t`${chosen.length} of ${open.length} selected`}</dd>
          <dt className="text-muted">{t('Due')}</dt><dd className="text-right"><InvoiceDue invoice={chosen[0] || open[0]} /></dd>
          <dt className="text-muted">{t('Balance due')}</dt><dd className="text-right font-semibold text-danger">{formatMoney(balance)}</dd>
        </BilledTo>

        <section aria-label={t('Invoices in this bill')} className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">{t('Invoices in this bill')}</h3>
          <p className="text-xs text-muted">{t('Tick the invoices this payment is for. The others stay open.')}</p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-xs sm:min-w-[480px]">
              <thead className="bg-inset text-muted">
                <tr>
                  <th className="w-px py-2.5 pl-3">
                    <input type="checkbox" className="size-4 cursor-pointer align-middle accent-brand" aria-label={t('Select all')} checked={chosen.length === open.length}
                      ref={(node) => { if (node) node.indeterminate = chosen.length > 0 && chosen.length < open.length; }}
                      onChange={(event) => setSkipped(new Set(event.target.checked ? [] : open.map((invoice) => invoice.id)))} />
                  </th>
                  <th className="px-3 py-2.5">{t('Invoice')}</th>
                  <th className="hidden px-3 py-2.5 sm:table-cell">{t('Issued')}</th>
                  <th className="hidden px-3 py-2.5 sm:table-cell">{t('Due')}</th>
                  <th className="hidden px-3 py-2.5 text-right sm:table-cell">{t('Total')}</th>
                  <th className="hidden px-3 py-2.5 text-right sm:table-cell">{t('Paid')}</th>
                  <th className="px-3 py-2.5 text-right">{t('Balance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {open.map((invoice) => (
                  <tr key={invoice.id} className={skipped.has(invoice.id) ? 'opacity-60' : ''}>
                    <td className="py-3 pl-3">
                      <input type="checkbox" className="size-4 cursor-pointer align-middle accent-brand" aria-label={t`Select ${invoice.id}`}
                        checked={!skipped.has(invoice.id)} onChange={() => toggle(invoice.id)} />
                    </td>
                    <td className="px-3 py-3">
                      <button type="button" onClick={() => openModal('recordPayment', { invoiceId: invoice.id })}
                        className="whitespace-nowrap font-semibold text-brand-text hover:underline cursor-pointer">{invoice.id}</button>
                      <span className="block sm:hidden"><InvoiceDue invoice={invoice} /></span>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-3 text-body sm:table-cell">{formatDate(invoice.issuedFullDate)}</td>
                    <td className="hidden whitespace-nowrap px-3 py-3 sm:table-cell"><InvoiceDue invoice={invoice} /></td>
                    <td className="hidden px-3 py-3 text-right tabular-nums text-body sm:table-cell">{formatMoney(invoice.total)}</td>
                    <td className="hidden px-3 py-3 text-right tabular-nums text-success sm:table-cell">{formatMoney(invoice.paidAmount)}</td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums text-ink">{formatMoney(invoice.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {chosen.length === 0 ? <p role="status" className="rounded-xl bg-canvas px-3.5 py-3 text-sm text-muted">{t('Tick at least one invoice to record a payment.')}</p> : <>
        <section aria-label={t('Remaining services')} className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">{t('Remaining services')}</h3>
          <ul className="divide-y divide-line-soft rounded-xl border border-line text-xs">
            {lines.map((line) => (
              <li key={line.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <span className="min-w-0 flex-1 basis-48 break-words text-ink">{line.description}</span>
                <span className="text-faint">{line.invoiceId}</span>
                <span className="w-24 text-right font-semibold tabular-nums text-ink">{formatMoney(line.balance)}</span>
              </li>
            ))}
          </ul>
        </section>

        <dl className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-muted">{t('Invoiced')}</dt><dd className="tabular-nums text-ink">{formatMoney(fromCents(cents((invoice) => invoice.total)))}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">{t('Paid')}</dt><dd className="tabular-nums text-success">{formatMoney(fromCents(cents((invoice) => invoice.paidAmount)))}</dd></div>
          <div className="flex justify-between gap-4 border-t border-line pt-1.5 font-bold"><dt className="text-ink">{t('Balance due')}</dt><dd className="tabular-nums text-danger">{formatMoney(balance)}</dd></div>
        </dl>
        {chosen.length > 1 && <p className="text-xs text-muted">{t('One payment pays the invoice due soonest first. Each invoice keeps its own number and receipt.')}</p>}

        {/* A new choice of invoices starts the form again, so an amount typed for another balance never stays. */}
        <PaymentForm key={chosen.map((invoice) => invoice.id).join()} balance={balance}
          fullHint={chosen.length > 1 ? t`Settles these ${chosen.length} invoices: ${formatMoney(balance)}` : t`Settles the balance of ${formatMoney(balance)}`}
          onSubmit={(payment) => (chosen.length > 1
            ? recordClientPayment(clientId, { ...payment, invoiceIds: chosen.map((invoice) => invoice.id) })
            : recordPayment(chosen[0].id, payment))}
          preview={(amount) => {
            const plan = combinedPlan(chosen, toCents(amount));
            return (
              <section aria-label={t('Payment allocation')} className="space-y-2 rounded-xl border border-line p-3.5">
                <h4 className="text-xs font-bold text-ink">{t('This payment will be applied to')}</h4>
                <ul className="space-y-2">{plan.map((item) => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="text-body">{item.id}</span>
                    <span className="font-semibold tabular-nums text-ink">{formatMoney(item.amount)} <span className="font-normal text-muted">· {item.balanceAfter === 0 ? t('Paid in full') : t`${formatMoney(item.balanceAfter)} remaining`}</span></span>
                  </li>
                ))}</ul>
              </section>
            );
          }} />
        </>}
      </div>
    </Modal>
  );
}
