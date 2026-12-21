import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Receipt } from './SharedReceiptPage';
import { formatMoney } from '../lib/money';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { useLanguage } from '../locales/language';
import { useCrm } from '../context/CrmContext';
import { requestDay } from '../lib/companyDetails';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const path = '/settings/receipt-links';
const audiences = { everyone: 'Billing staff and company users', staff: 'Billing staff only', off: 'Sharing off' };

function ReceiptPreview({ linkId, paused }) {
  const { t } = useLanguage();
  const { data, loading, error, reload } = useWorkspaceData(`${path}/${encodeURIComponent(linkId)}/preview`);
  if (loading) return <p role="status">{t('Opening receipt…')}</p>;
  if (error) return <p role="alert">{t(error.message)} <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton></p>;
  return <Receipt {...data} paused={paused} />;
}

export default function ReceiptLinkSettings({ canEditPolicy, clientId }) {
  const { t, formatDate } = useLanguage();
  const { notify } = useCrm();
  const { data, loading, error, reload } = useWorkspaceData(clientId ? `${path}?clientId=${encodeURIComponent(clientId)}` : path);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [preview, setPreview] = useState(null);
  const [stopping, setStopping] = useState(null);
  const policy = { ...data, ...draft };
  const disabled = busy || loading;

  async function save(link) {
    setBusy(true);
    setFailure('');
    try {
      if (link) {
        await requestWorkspace(`${path}/${encodeURIComponent(link.id)}/stop`, 'POST', {});
        setStopping(null);
        setPreview(null);
        notify('The receipt link is turned off.');
      } else {
        await requestWorkspace(path, 'PUT', { audience: policy.audience, days: policy.days });
        setDraft({});
        notify('Receipt sharing settings saved.');
      }
      reload();
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-4">
    {loading && <p role="status">{t('Loading…')}</p>}
    {error && <p role="alert">{t(error.message)} <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton></p>}
    {failure && <p role="alert" className="text-sm text-[#A42843]">{t(failure)}</p>}
    {data && <>
      {canEditPolicy ? <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="auth-field">{t('Who can share receipts')}
            <select disabled={disabled} value={policy.audience} onChange={(event) => setDraft({ ...draft, audience: event.target.value })}>
              {Object.entries(audiences).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          <label className="auth-field">{t('New links expire after')}
            <select disabled={disabled} value={policy.days} onChange={(event) => setDraft({ ...draft, days: Number(event.target.value) })}>
              {[7, 30, 90].map((days) => <option key={days} value={days}>{t`${days} days`}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-[#665D74]">{t('These settings apply to all companies. Turning sharing off pauses existing links until sharing is enabled again.')}</p>
        <PrimaryButton type="submit" disabled={disabled || (data.days === policy.days && data.audience === policy.audience)}>{t('Save settings')}</PrimaryButton>
      </form> : !clientId && data.audience !== 'everyone' && <p className="text-sm text-[#665D74]">
        {t(data.audience === 'off' ? 'Receipt link sharing is turned off.' : 'Only billing staff can share receipt links.')}
      </p>}
      <div className={canEditPolicy ? 'border-t border-[#ECE9F1] pt-4' : ''}>
        <h3 className="mb-2 text-sm font-semibold">{t('Unexpired receipt links')}</h3>
        {!data.links.length && <p className="text-sm text-[#766E84]">{t('No receipt links to manage.')}</p>}
        <SelectableList rows={data.links} kind="links" reload={reload} describe={r => r.company + ' · ' + r.receipt + ' · ' + formatMoney(r.amount)}>
          <ul className="divide-y divide-[#ECE9F1]">
            {data.links.map((link) => <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <RowCheck row={link} />
              <div className="min-w-0 flex-1 basis-64 space-y-1 [overflow-wrap:anywhere]">
                <p className="font-semibold">{link.company} · {formatMoney(link.amount)}</p>
                <p>{t`Invoice ${link.invoiceId}`} · {t(link.serviceName)}</p>
                <p className="text-xs text-[#665D74]">{link.receipt} · {t`Paid ${formatDate(link.date)}`} · {t(link.method)}</p>
                {link.isPreview && <p className="text-xs text-[#9A6314]">{t('Preview payment — no money charged')}</p>}
                <p className="text-xs text-[#665D74]">{t`Made by ${link.createdBy}`} · {t`Expires ${requestDay(formatDate, link.expiresAt)}`}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" aria-expanded={preview === link.id}
                  className="rounded-lg px-2 py-2 font-semibold text-plum-700 hover:bg-plum-50"
                  onClick={() => setPreview(preview === link.id ? null : link.id)}>
                  {t(preview === link.id ? 'Close' : 'View receipt')}
                </button>
                {stopping === link.id ? <div className="flex flex-wrap items-center gap-2">
                  <span>{t('Stop sharing this receipt?')}</span>
                  <SecondaryButton disabled={disabled} onClick={() => setStopping(null)}>{t('Cancel')}</SecondaryButton>
                  <PrimaryButton disabled={disabled} onClick={() => save(link)}>{t('Stop sharing')}</PrimaryButton>
                </div> : <SecondaryButton disabled={disabled} onClick={() => setStopping(link.id)}>{t('Stop sharing')}</SecondaryButton>}
              </div>
              {preview === link.id && <div className="w-full min-w-0">
                <ReceiptPreview linkId={link.id} paused={data.audience === 'off'} />
              </div>}
            </li>)}
          </ul>
        </SelectableList>
      </div>
    </>}
  </div>;
}
