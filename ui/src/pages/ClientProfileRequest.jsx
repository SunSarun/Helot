import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { FIELD_LABELS, requestDay } from '../lib/companyDetails';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

// Client page: legal detail changes a portal customer asked for, for staff who edit client profiles.
export default function ClientProfileRequest({ client }) {
  const { t, formatDate } = useLanguage();
  const { profileRequests, approveProfileRequest, declineProfileRequest, saving } = useCrm();
  const [declining, setDeclining] = useState(false);
  const [reply, setReply] = useState('');
  const request = profileRequests.find((item) => item.clientId === client.id);
  if (!request) return null;

  const decline = async (event) => {
    event.preventDefault();
    if (await declineProfileRequest(request.id, reply.trim())) {
      setDeclining(false);
      setReply('');
    }
  };

  return (
    <section aria-labelledby="profile-request-title" className="rounded-2xl border border-[#F0DDB4] bg-[#FFFBF3] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="profile-request-title" className="flex items-center gap-2 text-[15px] font-bold text-[#1E1926]">
            <ClipboardCheck className="h-4 w-4 text-[#9A6314]" aria-hidden="true" />{t('Company detail change requested')}
          </h2>
          <p className="mt-1 text-xs text-[#665D74]">
            {t`${request.requestedBy} asked from the client portal on ${requestDay(formatDate, request.requestedAt)}. Approving updates the client record.`}
          </p>
        </div>
        {!declining && (
          <div className="flex flex-wrap gap-2">
            <SecondaryButton disabled={saving} onClick={() => setDeclining(true)}>{t('Decline')}</SecondaryButton>
            <PrimaryButton disabled={saving} onClick={() => approveProfileRequest(request.id)}>{t('Approve changes')}</PrimaryButton>
          </div>
        )}
      </div>

      <table className="mt-4 w-full text-left text-[13px]">
        <thead className="hidden sm:table-header-group">
          <tr className="text-[11px] font-semibold uppercase tracking-wide text-[#8E869C]">
            <th scope="col" className="pb-2 pr-4 font-semibold">{t('Field')}</th>
            <th scope="col" className="pb-2 pr-4 font-semibold">{t('Current')}</th>
            <th scope="col" className="pb-2 font-semibold">{t('Requested')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F3E6CB]">
          {Object.entries(request.changes).map(([name, value]) => (
            <tr key={name} className="block py-2 sm:table-row sm:py-0">
              <th scope="row" className="block pr-4 font-semibold text-[#4E465C] sm:table-cell sm:py-2.5">{t(FIELD_LABELS[name])}</th>
              <td className="block break-words pr-4 text-[#766E84] sm:table-cell sm:py-2.5">
                <span className="sm:hidden">{t('Current')}: </span>{client[name] || '—'}
              </td>
              <td className="block break-words font-semibold text-[#1E1926] sm:table-cell sm:py-2.5">
                <span className="font-normal text-[#766E84] sm:hidden">{t('Requested')}: </span>{value || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {declining && (
        <form onSubmit={decline} className="mt-4 space-y-3 border-t border-[#F0DDB4] pt-4">
          <label className="auth-field">{t('Reply to the client (optional)')}
            <textarea rows={3} maxLength={2000} value={reply} disabled={saving} onChange={(event) => setReply(event.target.value)}
              placeholder={t('For example, ask for the updated registration certificate.')} />
          </label>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="submit" disabled={saving}>{t('Decline request')}</PrimaryButton>
            <SecondaryButton disabled={saving} onClick={() => { setDeclining(false); setReply(''); }}>{t('Cancel')}</SecondaryButton>
          </div>
        </form>
      )}
    </section>
  );
}
