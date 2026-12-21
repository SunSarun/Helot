import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { FileClock } from 'lucide-react';
import { useLanguage } from '../locales/language';
import { useCrm } from '../context/CrmContext';
import { todayKey } from '../lib/dates';
import DeleteAction from '../components/ui/DeleteAction';
import { Modal, PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const inputClass = 'w-full px-3.5 py-2.5 text-sm bg-[#F8F7FA] border border-[#E5E1ED] rounded-xl text-[#1E1926] placeholder-[#9B93AA] focus:bg-white focus:border-[#401457]/40 outline-none transition-all';
const labelClass = 'mb-1.5 block text-xs font-semibold text-[#4E465C]';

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
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#ECE9F1] bg-[#F8F7FA] p-4 text-xs">
          <div>
            <p className="text-[#766E84]">{t('Completed task')}</p>
            <p className="mt-0.5 font-semibold text-[#1E1926]">{draft.taskTitle || t('Task no longer listed')}</p>
          </div>
          <div>
            <p className="text-[#766E84]">{t('Drafted')}</p>
            <p className="mt-0.5 font-semibold text-[#1E1926]">{formatDate(draft.issuedFullDate, false, draft.issuedDate)}</p>
          </div>
        </div>
        <p className="text-xs text-[#766E84]">
          {draft.total ? t("The amount starts from the client's fee for this service. Change it if needed.") : t('No fee was found for this service. Enter the amount to bill.')}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="draft-total">{t('Amount (USD)')}</label>
            <input id="draft-total" type="number" min="0.01" step="0.01" inputMode="decimal" required className={inputClass}
              value={total} onChange={(event) => setTotal(event.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor="draft-due">{t('Due Date')}</label>
            <input id="draft-due" type="date" min={todayKey()} required className={inputClass}
              value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE9F1] pt-3">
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
  if (!draftInvoices.length) return null;

  return (
    <section aria-labelledby="draft-invoices-title" className="rounded-2xl border border-[#ECE9F1] bg-[#FAF9FC] shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
      <div className="flex items-start gap-3 border-b border-[#F1EFF5] px-6 py-4">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3ECF8] text-[#4F2170]"><FileClock size={18} aria-hidden="true" /></span>
        <div>
          <h2 id="draft-invoices-title" className="text-[17px] font-bold text-[#1E1926]">{t`Drafts to review (${draftInvoices.length})`}</h2>
          <p className="mt-0.5 text-xs text-[#766E84]">{t('Drafted when a client task was completed. Check the amount, then issue the invoice. Drafts are not counted in the totals.')}</p>
        </div>
      </div>
      <SelectableList rows={draftInvoices} kind="drafts" describe={r => r.clientName + ' · ' + t(r.serviceName)}>
        <ul className="divide-y divide-[#F1EFF5]">
          {draftInvoices.map((item) => (
            <li key={item.id} className="flex flex-col gap-3 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <RowCheck row={item} />
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-[#2D2638]">{item.clientName} · {t(item.serviceName)}</p>
                <p className="truncate text-[11px] text-[#8E869C]">
                  {item.taskTitle ? t`Task: ${item.taskTitle}` : t('Completed task')} · {t`Drafted ${formatDate(item.issuedFullDate, false, item.issuedDate)}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <span className="text-sm font-semibold tabular-nums text-[#1E1926]">{item.total ? `$${item.total.toLocaleString()}` : t('Amount needed')}</span>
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
