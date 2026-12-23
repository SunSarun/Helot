import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Invoice, Receipt } from './SharedDocumentPage';
import { formatMoney } from '../lib/money';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { useLanguage } from '../locales/language';
import { useCrm } from '../context/CrmContext';
import { requestDay } from '../lib/companyDetails';
import FilterBar from '../components/ui/FilterBar';
import { linkFilters, worthFiltering } from '../lib/listFilters';
import { useListFilters } from '../lib/useListFilters';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const path = '/settings/receipt-links';
const audiences = { everyone: 'Billing staff and company users', staff: 'Billing staff only', off: 'Sharing off' };

// The document as someone with the link sees it.
function DocumentPreview({ linkId, kind, paused }) {
  const { t } = useLanguage();
  const { data, loading, error, reload } = useWorkspaceData(`${path}/${encodeURIComponent(linkId)}/preview`);
  if (loading && !data) return <p role="status">{t('Loading…')}</p>;
  if (error) return <p role="alert">{t(error.message)} <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton></p>;
  return kind === 'invoice' ? <Invoice {...data} paused={paused} /> : <Receipt {...data} paused={paused} />;
}

export default function SharedLinkSettings({ canEditPolicy, clientId }) {
  const { t, formatDate } = useLanguage();
  const { notify } = useCrm();
  const { data, loading, error, reload } = useWorkspaceData(clientId ? `${path}?clientId=${encodeURIComponent(clientId)}` : path);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [preview, setPreview] = useState(null);
  const [stopping, setStopping] = useState(null);
  const policy = { ...data, ...draft };
  const all = data?.links ?? [];
  const list = useListFilters(linkFilters(all), { local: true });
  const links = all.filter((link) => list.matches(link, [link.company, link.invoiceId, link.receipt, link.serviceName, t(link.serviceName), link.createdBy]));
  const disabled = busy || loading;

  async function save(link) {
    setBusy(true);
    setFailure('');
    try {
      if (link) {
        await requestWorkspace(`${path}/${encodeURIComponent(link.id)}/stop`, 'POST', {});
        setStopping(null);
        setPreview(null);
        notify('The link is turned off.');
      } else {
        await requestWorkspace(path, 'PUT', { audience: policy.audience, days: policy.days });
        setDraft({});
        notify('Link sharing settings saved.');
      }
      reload();
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-4">
    {loading && !data && <p role="status">{t('Loading…')}</p>}
    {error && <p role="alert">{t(error.message)} <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton></p>}
    {failure && <p role="alert" className="text-sm text-danger">{t(failure)}</p>}
    {data && <>
      {canEditPolicy ? <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="auth-field">{t('Who can share invoices and receipts')}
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
        <p className="text-xs text-muted">{t('These settings apply to all companies. Links to files in Files expire after the same time. Turning sharing off pauses every link until sharing is enabled again.')}</p>
        <PrimaryButton type="submit" disabled={disabled || (data.days === policy.days && data.audience === policy.audience)}>{t('Save settings')}</PrimaryButton>
      </form> : !clientId && data.audience !== 'everyone' && <p className="text-sm text-muted">
        {t(data.audience === 'off' ? 'Link sharing is turned off.' : 'Only billing staff can share links to invoices and receipts.')}
      </p>}
      <div className={canEditPolicy ? 'border-t border-line pt-4' : ''}>
        <h3 className="mb-2 text-sm font-semibold">{t('Unexpired links')}</h3>
        {!all.length && <p className="text-sm text-muted">{t('No shared links to manage.')}</p>}
        {worthFiltering(all) && (
          <FilterBar list={list} placeholder="Search links" searchClassName="sm:w-56" className="px-0!" summary={t`${links.length} results`} />
        )}
        {all.length > 0 && !links.length && <p className="py-4 text-sm text-muted">{t('No matching records.')}</p>}
        <SelectableList rows={links} kind="links" reload={reload} describe={r => r.company + ' · ' + (r.receipt || r.invoiceId) + ' · ' + formatMoney(r.amount)}>
          <ul className="divide-y divide-line">
            {links.map((link) => <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <RowCheck row={link} />
              <div className="min-w-0 flex-1 basis-64 space-y-1 [overflow-wrap:anywhere]">
                <p className="font-semibold">{link.company} · {formatMoney(link.amount)}</p>
                <p>{t`Invoice ${link.invoiceId}`} · {t(link.serviceName)}</p>
                <p className="text-xs text-muted">{link.kind === 'invoice'
                  ? <>{t('Whole invoice')} · {t('Issued')} {formatDate(link.date)}</>
                  : <>{link.receipt} · {t`Paid ${formatDate(link.date)}`} · {t(link.method)}</>}</p>
                {link.isPreview && <p className="text-xs text-warning">{t('Preview payment — no money charged')}</p>}
                <p className="text-xs text-muted">{t`Made by ${link.createdBy}`} · {t`Expires ${requestDay(formatDate, link.expiresAt)}`}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" aria-expanded={preview === link.id}
                  className="rounded-lg px-2 py-2 font-semibold text-brand-text hover:bg-brand-softer"
                  onClick={() => setPreview(preview === link.id ? null : link.id)}>
                  {t(preview === link.id ? 'Close' : link.kind === 'invoice' ? 'View invoice' : 'View receipt')}
                </button>
                {stopping === link.id ? <div className="flex flex-wrap items-center gap-2">
                  <span>{t('Stop sharing this link?')}</span>
                  <SecondaryButton disabled={disabled} onClick={() => setStopping(null)}>{t('Cancel')}</SecondaryButton>
                  <PrimaryButton disabled={disabled} onClick={() => save(link)}>{t('Stop sharing')}</PrimaryButton>
                </div> : <SecondaryButton disabled={disabled} onClick={() => setStopping(link.id)}>{t('Stop sharing')}</SecondaryButton>}
              </div>
              {preview === link.id && <div className="w-full min-w-0">
                <DocumentPreview linkId={link.id} kind={link.kind} paused={data.audience === 'off'} />
              </div>}
            </li>)}
          </ul>
        </SelectableList>
      </div>
    </>}
  </div>;
}
