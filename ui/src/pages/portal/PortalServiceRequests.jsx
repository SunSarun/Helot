import SelectableList, { RowCheck } from '../../components/ui/SelectableList';
import { useState } from 'react';
import { FileText, MessageSquareReply } from 'lucide-react';
import { Modal, PrimaryButton, SecondaryButton, StatusBadge } from '../../components/ui/Primitives';
import DeleteAction from '../../components/ui/DeleteAction';
import { useCrm } from '../../context/CrmContext';
import { dateLabel, timestampKey } from '../../lib/dates';
import { useLanguage } from '../../locales/language';

const fieldClass = 'w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3.5 py-2.5 text-sm text-[#1E1926] outline-none transition-all focus:border-[#401457]/40 focus:bg-white';
const labelClass = 'mb-1.5 block text-xs font-semibold text-[#4E465C]';

// What the customer sees for each request status.
const STATUS_LABELS = {
  Pending: 'Waiting for reply',
  Approved: 'Approved',
  Declined: 'Declined',
  Cancelled: 'Cancelled',
};

function RequestDate({ value }) {
  const { formatDate } = useLanguage();
  const key = timestampKey(value);
  return key ? <time dateTime={key}>{formatDate(key, true, dateLabel(key))}</time> : null;
}

export function RequestServiceModal({ onClose }) {
  const { t } = useLanguage();
  const { services, serviceRequests = [], requestService, saving } = useCrm();
  const waiting = new Set(serviceRequests.filter((item) => item.status === 'Pending').map((item) => item.serviceId));
  const [serviceId, setServiceId] = useState(services.find((item) => !waiting.has(item.id))?.id || '');
  const [note, setNote] = useState('');
  const service = services.find((item) => item.id === serviceId);

  const submit = async (event) => {
    event.preventDefault();
    if (await requestService({ serviceId, note })) onClose();
  };

  return (
    <Modal open onClose={onClose} title={t('Request a service')}
      subtitle={t('Choose a service and our team will contact you about the next steps.')}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="request-service">{t('Service')}</label>
          <select id="request-service" className={fieldClass} value={serviceId} required
            onChange={(event) => setServiceId(event.target.value)}>
            {services.map((item) => (
              <option key={item.id} value={item.id} disabled={waiting.has(item.id)}>
                {waiting.has(item.id) ? t`${t(item.name)} (already requested)` : `${t(item.name)} · ${t(item.cycle)}`}
              </option>
            ))}
          </select>
        </div>
        {service?.requiredDocs?.length > 0 && (
          <div className="rounded-xl bg-[#F8F5FB] p-4">
            <p className="mb-2 text-xs font-semibold text-[#4E465C]">{t('Documents usually needed')}</p>
            <ul className="space-y-1.5 text-sm text-[#3E374B]">
              {service.requiredDocs.map((doc) => (
                <li key={doc} className="flex gap-2"><FileText size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-[#6C378B]" />{t(doc)}</li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <label className={labelClass} htmlFor="request-note">{t('Anything we should know? (optional)')}</label>
          <textarea id="request-note" className={`${fieldClass} min-h-24`} maxLength={2000} value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('For example, the period you need covered or a deadline.')} />
        </div>
        <div className="flex justify-end gap-2.5 pt-1">
          <SecondaryButton onClick={onClose} disabled={saving}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving || !serviceId}>{t('Send request')}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

export function ServiceRequestList() {
  const { t } = useLanguage();
  const { serviceRequests = [], cancelServiceRequest, deleteServiceRequest, saving } = useCrm();
  return (
    <SelectableList rows={serviceRequests} kind="requests" describe={r => t(r.serviceName) + ' · ' + t(r.status)}>
      <ul className="divide-y divide-[#F1EFF5]">
        {serviceRequests.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <RowCheck row={item} />
              <div className="min-w-0">
                <p className="font-semibold text-[#1E1926]">{t(item.serviceName)}</p>
                <p className="text-xs text-[#766E84]">{t('Requested')} <RequestDate value={item.requestedAt} /></p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge label={STATUS_LABELS[item.status] || item.status} variant={item.status} />
                {item.status === 'Pending' && (
                  <SecondaryButton onClick={() => cancelServiceRequest(item.id)} disabled={saving}
                    aria-label={t`Cancel request for ${t(item.serviceName)}`}>{t('Cancel request')}</SecondaryButton>
                )}
                <DeleteAction compact name={t`request for ${t(item.serviceName)}`} onDelete={() => deleteServiceRequest(item.id)}
                  className="h-10! w-10!"
                  message={t(item.status === 'Pending'
                    ? 'The request is cancelled and removed from your list. The data stays in our records.'
                    : 'The request is removed from your list. The data stays in our records.')} />
              </div>
            </div>
            {item.note && <p className="whitespace-pre-wrap break-words text-sm text-[#5A5268]">{item.note}</p>}
            {item.response && (
              <p className="flex gap-2 rounded-xl bg-[#F8F5FB] px-3 py-2 text-sm text-[#3E374B]">
                <MessageSquareReply size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[#6C378B]" />
                <span className="whitespace-pre-wrap break-words"><span className="font-semibold">{t('Reply from our team:')}</span> {item.response}</span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </SelectableList>
  );
}
