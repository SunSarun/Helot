import { useState } from 'react';
import { useLanguage } from '../../locales/language';
import { formatMoney } from '../../lib/money';
import { paymentPlan } from '../../lib/paymentPlan';
import { StatusBadge } from './Primitives';

export default function InvoiceServices({ invoice }) {
  const { t } = useLanguage();
  const [showPaid, setShowPaid] = useState(false);
  const paid = invoice.lines.filter((line) => line.balance <= 0);
  const shown = invoice.lines.filter((line) => showPaid || line.balance > 0);
  return <section aria-label={t('Service balances')} className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-ink">{t('Service balances')}</h3>
      {paid.length > 0 && <button type="button" aria-pressed={showPaid} className="text-xs font-semibold text-brand-text underline-offset-4 hover:underline" onClick={() => setShowPaid(!showPaid)}>{showPaid ? t('Hide paid services') : t`Show paid services (${paid.length})`}</button>}
    </div>
    {shown.length ? <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[480px] text-left text-xs">
        <thead className="bg-inset text-muted"><tr>{['Description', 'Total', 'Paid', 'Remaining', 'Status'].map((label, index) => <th key={label} className={`px-3 py-2.5 ${index > 0 && index < 4 ? 'text-right' : ''}`}>{t(label)}</th>)}</tr></thead>
        <tbody className="divide-y divide-line-soft">{shown.map((line) => <tr key={line.id}>
          <td className="min-w-40 break-words px-3 py-3 text-ink">{line.description}</td>
          <td className="px-3 py-3 text-right tabular-nums text-body">{formatMoney(line.total)}</td>
          <td className="px-3 py-3 text-right tabular-nums text-success">{formatMoney(line.paidAmount)}</td>
          <td className="px-3 py-3 text-right font-bold tabular-nums text-ink">{formatMoney(line.balance)}</td>
          <td className="px-3 py-3"><StatusBadge label={line.status} /></td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="rounded-xl bg-success-soft p-3 text-sm text-success">{t('All services on this invoice are paid.')}</p>}
    <p className="text-xs text-muted">{t('Payments clear the smallest remaining service or charge first. Paid items stay in the invoice history.')}{invoice.vatAmount > 0 && ` ${t('Line totals include VAT.')}`}</p>
  </section>;
}

export function PaymentAllocationPreview({ invoice, amount }) {
  const { t } = useLanguage();
  const plan = paymentPlan(invoice.lines, amount);
  if (!plan.length) return null;
  return <section aria-label={t('Payment allocation')} className="space-y-2 rounded-xl border border-line p-3.5">
    <h4 className="text-xs font-bold text-ink">{t('This payment will be applied to')}</h4>
    <ul className="space-y-2">{plan.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-2 text-xs">
      <span className="min-w-0 flex-1 basis-40 break-words text-body">{item.description}</span>
      <span className="font-semibold tabular-nums text-ink">{formatMoney(item.amount)} <span className="font-normal text-muted">· {item.balanceAfter === 0 ? t('Paid in full') : t`${formatMoney(item.balanceAfter)} remaining`}</span></span>
    </li>)}</ul>
  </section>;
}

export function PaymentAllocations({ payment }) {
  const { t } = useLanguage();
  if (!payment.allocations?.length) return null;
  return <div className="mt-2 border-t border-line pt-2 text-xs text-muted">
    <p className="mb-1 font-semibold">{t('Applied to services')}</p>
    <ul className="space-y-1">{payment.allocations.map((item) => <li key={item.lineId} className="flex justify-between gap-3"><span className="min-w-0 break-words">{item.description}</span><span className="shrink-0 tabular-nums">{formatMoney(item.amount)}</span></li>)}</ul>
  </div>;
}
