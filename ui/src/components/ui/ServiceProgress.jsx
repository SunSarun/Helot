import { useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { dateKey, dateLabel } from '../../lib/dates';
import { useLanguage } from '../../locales/language';
import { Modal, PrimaryButton, SecondaryButton, StatusBadge, StatusSelect } from './Primitives';

const statuses = ['Not Started', 'In Progress', 'Completed'];

export function ProgressSummary({ percent = 0 }) {
  const { t } = useLanguage();
  return (
    <span className="flex min-w-20 items-center gap-2 whitespace-nowrap">
      <span
        className="block h-1.5 w-12 flex-1 overflow-hidden rounded-full bg-[#F1EFF5]"
        role="progressbar"
        aria-label={t("Service progress")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span className="block h-full rounded-full bg-[#0F6B66]" style={{ width: `${percent}%` }} />
      </span>
      <span className="text-xs font-semibold tabular-nums text-[#146C66]">{percent}%</span>
    </span>
  );
}

function StageForm({ stage, engagementId, onClose }) {
  const { t } = useLanguage();
  const { saving, updateEngagementProgress } = useCrm();
  const [status, setStatus] = useState(stage.status);
  const [dueDate, setDueDate] = useState(dateKey(stage.dueDate));
  const [customerNote, setCustomerNote] = useState(stage.customerNote ?? '');
  const changes = {};
  if (status !== stage.status) changes.status = status;
  if (dueDate !== dateKey(stage.dueDate)) changes.dueDate = dueDate;
  if (customerNote !== (stage.customerNote ?? '')) changes.customerNote = customerNote;

  async function submit(event) {
    event.preventDefault();
    if (saving || !Object.keys(changes).length) return;
    if (await updateEngagementProgress(engagementId, { stageId: stage.id, ...changes })) onClose();
  }

  return (
    <form className="space-y-4 border-t border-[#ECE9F1] bg-[#FCFBFD] p-4" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`stage-status-${stage.id}`} className="mb-1.5 block text-[13px] font-semibold text-[#372A43]">{t("Status")}</label>
          <StatusSelect id={`stage-status-${stage.id}`} value={status} options={statuses}
            onChange={(event) => setStatus(event.target.value)} disabled={saving} />
        </div>
        <label className="auth-field">
          {t("Due date")}
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} disabled={saving} />
        </label>
      </div>
      <div className="auth-field">
        <label htmlFor={`customer-note-${stage.id}`}>{t("Customer-visible update")}</label>
        <textarea
          id={`customer-note-${stage.id}`}
          value={customerNote}
          onChange={(event) => setCustomerNote(event.target.value)}
          aria-describedby={`stage-visibility-${stage.id}`}
          maxLength={1000}
          rows={3}
          disabled={saving}
        />
        <span id={`stage-visibility-${stage.id}`} className="text-xs font-normal text-[#766E84]">{t("The customer can see this note in their portal.")}</span>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <SecondaryButton onClick={onClose}>{t("Cancel")}</SecondaryButton>
        <PrimaryButton type="submit" disabled={saving || !Object.keys(changes).length}>{t("Save stage")}</PrimaryButton>
      </div>
    </form>
  );
}

export function ServiceProgressModal({ engagement, onClose }) {
  const { t, formatDate } = useLanguage();
  const { activeRole, documents, saving } = useCrm();
  const [editStage, setEditStage] = useState('');
  const stages = engagement.progress?.stages ?? [];
  const completed = stages.filter(({ status }) => status === 'Completed').length;
  const checklist = documents.filter((item) => item.clientId === engagement.clientId && [engagement.serviceName, engagement.serviceShort].includes(item.serviceName));

  return (
    <Modal open onClose={onClose} title={t("Service progress tracker")} subtitle={`${engagement.clientName} · ${t(engagement.serviceName)}`} maxWidth="max-w-2xl">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F5FB] p-4">
          <p className="text-sm font-semibold text-[#1E1926]">{t`${completed} of ${stages.length} stages completed`}</p>
          <ProgressSummary percent={engagement.progress?.percent} />
        </div>
        {stages.length ? (
          <ol className="space-y-3">
            {stages.map((stage, index) => (
              <li key={stage.id} className="overflow-hidden rounded-xl border border-[#ECE9F1]">
                <button type="button" aria-expanded={editStage === stage.id} disabled={saving} onClick={() => setEditStage((current) => current === stage.id ? '' : stage.id)}
                  className="flex w-full items-start gap-3 p-3 text-left hover:bg-[#FAF9FC] sm:p-4">
                  <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${stage.status === 'Completed' ? 'bg-[#E6F4EC] text-[#1E6F43]' : 'bg-[#F3ECF8] text-[#401457]'}`}>
                    {stage.status === 'Completed' ? <CheckCircle2 size={16} /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold text-[#1E1926]">{t(stage.label)}</span>
                    {stage.dueDate && <span className="block text-xs text-[#766E84]">{t`Due ${formatDate(stage.dueDate, true, dateLabel(stage.dueDate))}`}</span>}
                    {stage.completedAt && <span className="block text-xs text-[#766E84]">{t("Completed")} · {formatDate(stage.completedAt, true, dateLabel(stage.completedAt))}</span>}
                    {stage.customerNote && <span className="mt-1 block whitespace-pre-wrap break-words text-xs text-[#5A5268]">{stage.customerNote}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <StatusBadge label={stage.status} />
                    <ChevronDown size={15} className={`text-[#766E84] ${editStage === stage.id ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </span>
                </button>
                {editStage === stage.id && <StageForm stage={stage} engagementId={engagement.id} onClose={() => setEditStage('')} />}
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-[#766E84]">{t("No stages are configured for this service.")}</p>}
        {activeRole.permissions.confidentialDocs && (
          <section className="border-t border-[#ECE9F1] pt-4">
            <h3 className="text-sm font-bold text-[#1E1926]">{t("Client document checklist")}</h3>
            {checklist.length ? (
              <ul className="mt-2 divide-y divide-[#F1EFF5]">
                {checklist.map((item) => (
                  <li key={item.id}>
                    <Link to={`/documents?record=${encodeURIComponent(item.id)}`} className="flex items-center justify-between gap-2 rounded-lg py-2 text-sm hover:bg-[#FAF9FC]">
                      <span className="min-w-0 break-words text-[#401457]">{t(item.documentName)}</span>
                      <StatusBadge label={item.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-[#766E84]">{t("No documents on this checklist.")}</p>}
          </section>
        )}
      </div>
    </Modal>
  );
}
