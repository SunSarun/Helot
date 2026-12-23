import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { FileClock } from 'lucide-react';
import { formatMoney } from '../lib/money';
import { useLanguage } from '../locales/language';
import { useCrm } from '../context/CrmContext';
import { todayKey } from '../lib/dates';
import DeleteAction from '../components/ui/DeleteAction';
import FilterBar from '../components/ui/FilterBar';
import { draftFilters, worthFiltering } from '../lib/listFilters';
import { useListFilters } from '../lib/useListFilters';
import { Modal, PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const inputClass = 'w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-xl text-ink placeholder-placeholder focus:bg-surface focus:border-brand-border/40 outline-none transition-all';
const labelClass = 'mb-1.5 block text-xs font-semibold text-body';

// Completing a client task drafts an invoice. Finance checks the amount and issues it,
// which gives it an invoice number and makes it payable, or discards it.
function ReviewDraft({ draft, onClose }) {
  const { t, formatDate } = useLanguage();
  const { issueInvoice, discardDraftInvoice, saving } = useCrm();
  const [total, setTotal] = useState(draft.total ? String(draft.total) : '');
  const [dueDate, setDueDate] = useState(todayKey(15));
  const amount = Number(total);
  const valid = total !== '' && amount > 0 && Math.round(amount * 100) === amount * 100 && dueDate >= todayKey();

  return (
    <Modal open onClose={onClose} title={t('Review draft invoice')} subtitle={`${draft.clientName} • ${t(draft.serviceName)}`}>
      <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        if (valid && await issueInvoice(draft.id, { total: amount, dueDate })) onClose();
      }}>
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-canvas p-4 text-xs">
          <div>
            <p className="text-muted">{t('Completed task')}</p>
            <p className="mt-0.5 font-semibold text-ink">{draft.taskTitle || t('Task no longer listed')}</p>
          </div>
          <div>
            <p className="text-muted">{t('Drafted')}</p>
            <p className="mt-0.5 font-semibold text-ink">{formatDate(draft.issuedFullDate, false, draft.issuedDate)}</p>
          </div>
        </div>
        <p className="text-xs text-muted">
          {draft.total ? t("The amount starts from the client's fee for this service. Change it if needed.") : t('No fee was found for this service. Enter the amount to bill.')}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="draft-total">{t('Amount (USD)')}</label>
            <input id="draft-total" type="number" min="0.01" step="0.01" inputMode="decimal" required className={inputClass}
              value={total} onChange={(event) => setTotal(event.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor="draft-due">{t('Due date')}</label>
            <input id="draft-due" type="date" min={todayKey()} required className={inputClass}
              value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <DeleteAction name={t('draft invoice')} onDelete={() => discardDraftInvoice(draft.id)}
            message={t('The draft will no longer appear in Billing, and the task will not be billed again. The data stays in the database.')} />
          <div className="flex gap-2">
            <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
            <PrimaryButton type="submit" disabled={!valid || saving}>{t('Issue invoice')}</PrimaryButton>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function DraftInvoices({ openId = '', onOpened }) {
  const { t, formatDate } = useLanguage();
  const { draftInvoices } = useCrm();
  const [reviewing, setReviewing] = useState(openId);
  const draft = draftInvoices.find(({ id }) => id === reviewing);
  const list = useListFilters(draftFilters(draftInvoices), { local: true });
  const shown = draftInvoices.filter((item) => list.matches(item, [item.clientName, item.serviceName, t(item.serviceName), item.taskTitle]));
  if (!draftInvoices.length) return null;

  return (
    <section aria-labelledby="draft-invoices-title" className="rounded-2xl border border-brand-line bg-surface shadow-card">
      <div className="flex items-start gap-3 border-b border-line px-5 py-4">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text"><FileClock size={18} aria-hidden="true" /></span>
        <div>
          <h2 id="draft-invoices-title" className="text-base font-semibold text-ink">{t`Drafts to review (${draftInvoices.length})`}</h2>
          <p className="mt-0.5 text-xs text-muted">{t('Drafted when a client task was completed. Check the amount, then issue the invoice. Drafts are not counted in the totals.')}</p>
        </div>
      </div>
      {worthFiltering(draftInvoices) && <FilterBar list={list} placeholder="Search invoice or client" searchClassName="sm:w-64" summary={t`${shown.length} invoices`} />}
      {!shown.length && <p className="px-5 py-8 text-center text-sm text-muted">{t('No matching records.')}</p>}
      <SelectableList rows={shown} kind="drafts" describe={r => r.clientName + ' · ' + t(r.serviceName)}>
        <ul className="divide-y divide-line-soft">
          {shown.map((item) => (
            <li key={item.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <RowCheck row={item} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{item.clientName} · {t(item.serviceName)}</p>
                  <p className="truncate text-xs text-muted">
                    {item.taskTitle ? t`Task: ${item.taskTitle}` : t('Completed task')} · {t`Drafted ${formatDate(item.issuedFullDate, false, item.issuedDate)}`}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <span className="text-sm font-semibold tabular-nums text-ink">{item.total ? formatMoney(item.total) : t('Amount needed')}</span>
                <SecondaryButton onClick={() => setReviewing(item.id)}>{t('Review')}</SecondaryButton>
              </div>
            </li>
          ))}
        </ul>
      </SelectableList>
      {draft && <ReviewDraft key={draft.id} draft={draft} onClose={() => { setReviewing(''); onOpened?.(); }} />}
    </section>
  );
}
