import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Download, Link2, ReceiptText } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { requestWorkspace } from '../../lib/workspaceApi';
import { downloadFile } from '../../lib/crmFiles';
import { formatMoney, fromCents, toCents, validAmount } from '../../lib/money';
import { dateLabel } from '../../lib/dates';
import InvoiceDue from '../../components/ui/InvoiceDue';
import ReceiptActions from '../../components/billing/ReceiptActions';
import InvoiceServices, { PaymentAllocationPreview, PaymentAllocations } from '../../components/ui/InvoiceServices';
import { FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, SegmentedTabs, StatusBadge } from '../../components/ui/Primitives';

export default function PortalInvoicesPage() {
  const { t, formatDate } = useLanguage();
  const { notify } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/portal/invoices');
  const [tab, setTab] = useState('invoices');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentType, setPaymentType] = useState('Full');
  const [amount, setAmount] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const pending = useRef(new Map());
  const invoices = data?.invoices ?? [];
  const invoice = invoices.find((inv) => inv.id === selected);
  const preview = data?.previewPaymentsEnabled === true;
  const needle = search.trim().toLowerCase();
  const shown = invoices.filter((inv) => (!needle || `${inv.id} ${inv.serviceName}`.toLowerCase().includes(needle))
    && (!status || (status === 'Overdue' ? inv.isOverdue : inv.status === status)));
  const receipts = invoices.flatMap((inv) => inv.payments.map((p) => ({ invoice: inv, payment: p }))).filter(({ invoice: inv, payment: p }) => !needle || `${inv.id} ${p.receiptNumber} ${inv.serviceName}`.toLowerCase().includes(needle));
  const close = () => { if (!paying) { setSelected(null); setConfirm(false); setPaymentError(''); } };
  const open = (inv, pay = false) => {
    const intent = pending.current.get(inv.id);
    setSelected(inv.id); setConfirm(pay || !!intent); setPaymentError('');
    setPaymentType(intent?.paymentType || 'Full'); setAmount(intent?.amount ?? ''); setUnconfirmed(!!intent);
  };
  const partialValid = validAmount(amount) && toCents(amount) < toCents(invoice?.balance);
  const paymentValid = paymentType === 'Full' || partialValid;
  const receiptPath = (inv, payment) => `/portal/invoices/${inv.id}/receipts/${payment.id}`;

  async function pay() {
    if (!invoice || paying || (!unconfirmed && !paymentValid)) return;
    const intent = pending.current.get(invoice.id) || {
      confirmPreview: true, paymentType, requestId: crypto.randomUUID(),
      ...(paymentType === 'Partial' ? { amount: Number(amount) } : {}),
    };
    pending.current.set(invoice.id, intent);
    setPaying(true);
    setPaymentError('');
    try {
      await requestWorkspace(`/portal/invoices/${invoice.id}/pay`, 'POST', intent);
      pending.current.delete(invoice.id);
      setUnconfirmed(false);
      reload();
      setConfirm(false);
      notify('Preview payment recorded. Your receipt is ready.');
    } catch (err) {
      setPaymentError(err.message);
      const uncertain = !err.status || err.status >= 500;
      setUnconfirmed(uncertain);
      if (!uncertain) pending.current.delete(invoice.id);
    }
    finally { setPaying(false); }
  }

  return <div className="space-y-6">
    {/* Sharing receipts is a setting, so it is a quiet link-button; the list itself refreshes whenever the page opens. */}
    <PageHeader title={t('Invoices')} subtitle={t('Your invoices, what is left to pay, and your receipts.')} actions={(
      <Link to="/portal/settings#receipt-links"
        className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-canvas">
        <Link2 size={16} aria-hidden="true" />{t('Manage receipt links')}
      </Link>
    )} />
    {preview && <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">{t('Preview payments only. The Pay button records a payment without charging or transferring money.')}</p>}
    {loading && !data && <p role="status">{t('Loading…')}</p>}
    {error && <p role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-danger">{t(error.message)} <button type="button" className="underline" onClick={reload}>{t('Retry')}</button></p>}
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex flex-col gap-2.5 border-b border-line px-5 py-3 sm:flex-row sm:flex-wrap sm:items-center">
        <SegmentedTabs label={t('Billing views')} value={tab} onChange={setTab} options={[
          { value: 'invoices', label: t('Invoices') },
          { value: 'receipts', label: t('Receipts') },
        ]} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search invoices or receipts" className="sm:ml-auto sm:w-64" />
        {tab === 'invoices' && <FilterSelect label="Invoice status" value={status} onChange={setStatus} className="sm:w-40"
          options={[{ value: '', label: 'All statuses' }, ...['Unpaid', 'Partial', 'Paid', 'Overdue'].map((value) => ({ value, label: value }))]} />}
      </div>
      {tab === 'invoices' ? (
        <ul key="invoices" className="divide-y divide-line-soft">
          {shown.map((inv) => <li key={inv.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <div className="min-w-0 flex-1 basis-48">
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-ink">{inv.id}</h2><StatusBadge label={inv.status} />{inv.isOverdue && <StatusBadge label="Overdue" />}</div>
              <p className="mt-1 text-sm text-muted">{t(inv.serviceName)}</p>
            </div>
            <div className="min-w-28 text-sm"><p className="mb-1 text-xs text-muted">{t('Due')}</p><InvoiceDue invoice={inv} /></div>
            <div className="min-w-28"><p className="text-xs text-muted">{t('Balance due')}</p><p className="font-semibold tabular-nums text-ink">{formatMoney(inv.balance)}</p></div>
            <div className="flex flex-wrap gap-2"><SecondaryButton onClick={() => open(inv)}>{t('View invoice')}</SecondaryButton>{preview && inv.balance > 0 && <PrimaryButton onClick={() => open(inv, true)}>{t('Pay')}</PrimaryButton>}</div>
          </li>)}
          {data && !shown.length && <li className="px-5 py-10 text-center text-sm text-muted">{t('No invoices to show.')}</li>}
        </ul>
      ) : (
        <ul key="receipts" className="divide-y divide-line-soft">
          {receipts.map((receipt) => {
            const { invoice: inv, payment } = receipt;
            return <li key={inv.id + ':' + payment.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <ReceiptText size={22} className="shrink-0 text-brand-text" aria-hidden="true" />
              <div className="min-w-0 flex-1 basis-48"><h2 className="break-all text-sm font-semibold text-ink">{payment.receiptNumber}</h2><p className="mt-1 text-xs text-muted">{inv.id} · {formatDate(payment.date)} · {t(payment.method)}</p>{payment.isPreview && <p className="mt-1 text-xs font-semibold text-warning">{t('Preview payment — no money charged')}</p>}</div>
              <p className="font-semibold tabular-nums text-success">{formatMoney(payment.amount)}</p>
              <div className="flex flex-wrap gap-2">
                <ReceiptActions basePath={receiptPath(inv, payment)} receiptNumber={payment.receiptNumber} />
                <SecondaryButton onClick={() => open(inv)}>{t('View invoice')}</SecondaryButton>
              </div>
            </li>;
          })}
          {data && !receipts.length && <li className="px-5 py-10 text-center text-sm text-muted">{t('Receipts appear here after a payment is recorded.')}</li>}
        </ul>
      )}
    </section>

    {invoice && <Modal open onClose={close} title={invoice.id} subtitle={invoice.clientName} maxWidth="max-w-2xl">
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap justify-between gap-4"><div><p className="font-bold text-brand-text">Shalom Solution</p><p className="mt-1 text-xs text-muted">{t('Issued')} · {formatDate(invoice.issuedFullDate, true, dateLabel(invoice.issuedFullDate))}</p></div><div className="text-right"><StatusBadge label={invoice.status} /><p className="mt-2 text-xs text-muted">{t('Due')}</p><InvoiceDue invoice={invoice} /></div></div>
        <InvoiceServices invoice={invoice} />
        <dl className="space-y-2 rounded-xl bg-canvas p-4">
          {[[t('Subtotal'), invoice.subtotal], [`${t('VAT')} (${invoice.vatRate}%)`, invoice.vatAmount], [t('Total'), invoice.total], [t('Paid'), invoice.paidAmount], [t('Balance due'), invoice.balance]].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums text-ink">{formatMoney(value)}</dd></div>)}
        </dl>
        {invoice.payments.length > 0 && <div><h3 className="mb-2 font-semibold text-ink">{t('Receipts')}</h3><ul className="space-y-2">{invoice.payments.map((p) => <li key={p.id} className="rounded-xl border border-line p-3"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="break-all text-xs font-semibold text-ink">{p.receiptNumber}</p><p className="text-body">{formatDate(p.date)} · {formatMoney(p.amount)} · {t(p.method)}</p></div><div className="flex flex-wrap gap-2"><ReceiptActions compact basePath={receiptPath(invoice, p)} receiptNumber={p.receiptNumber} /></div></div>{p.isPreview && <p className="mt-2 text-xs text-warning">{t('Preview payment — no money charged')}</p>}<PaymentAllocations payment={p} /></li>)}</ul></div>}
        {preview && invoice.balance > 0 && confirm && <div className="space-y-3 rounded-xl bg-warning-soft p-4 text-warning">
          <p>{t('Choose a full or partial preview payment. A receipt is created for the amount recorded. No money is charged or transferred.')}</p>
          <fieldset disabled={paying || unconfirmed} className="flex flex-wrap gap-4">
            <legend className="mb-2 font-semibold">{t('Payment type')}</legend>
            {['Full', 'Partial'].map((type) => <label key={type} className="flex cursor-pointer items-center gap-2"><input type="radio" name="portal-payment-type" checked={paymentType === type} onChange={() => setPaymentType(type)} className="accent-brand" />{t(type === 'Full' ? 'Full payment' : 'Partial payment')}</label>)}
          </fieldset>
          {paymentType === 'Partial' ? <div>
            <label htmlFor="portal-payment-amount" className="mb-1 block text-xs font-semibold">{t('Amount (USD)')}</label>
            <input id="portal-payment-amount" type="number" min="0.01" max={fromCents(toCents(invoice.balance) - 1)} step="0.01" inputMode="decimal" disabled={paying || unconfirmed} value={amount} onChange={(event) => setAmount(event.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink" />
            {amount !== '' && !partialValid && !unconfirmed && <p className="mt-1 text-xs text-danger">{t('A partial payment must be more than zero and less than the balance.')}</p>}
          </div> : <p className="font-bold">{formatMoney(invoice.balance)}</p>}
          {paymentValid && <PaymentAllocationPreview invoice={invoice} amount={paymentType === 'Full' ? invoice.balance : amount} />}
          {unconfirmed && <p role="status" className="text-xs font-semibold">{t('The payment result is unconfirmed. Retry this payment to check it before starting another.')}</p>}
          <div className="flex flex-wrap gap-2"><PrimaryButton disabled={paying || loading || (!unconfirmed && !paymentValid)} onClick={pay}>{t(paying ? 'Recording payment…' : unconfirmed ? 'Retry payment' : 'Confirm preview payment')}</PrimaryButton><SecondaryButton disabled={paying} onClick={() => setConfirm(false)}>{t('Cancel')}</SecondaryButton></div>
        </div>}
        {paymentError && <p role="alert" className="text-danger">{t(paymentError)}</p>}
        <div className="flex flex-wrap justify-end gap-2"><SecondaryButton disabled={paying} onClick={() => downloadFile(`/portal/invoices/${invoice.id}/document`)}><Download size={15} aria-hidden="true" />{t('Download invoice PDF')}</SecondaryButton>{preview && invoice.balance > 0 && !confirm && <PrimaryButton disabled={paying || loading} onClick={() => setConfirm(true)}>{t('Pay')}</PrimaryButton>}</div>
      </div>
    </Modal>}
  </div>;
}
