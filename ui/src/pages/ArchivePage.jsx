import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { dateKey, dateLabel } from '../lib/dates';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { useLanguage } from '../locales/language';
import FilterBar from '../components/ui/FilterBar';
import { useListFilters } from '../lib/useListFilters';
import { activityFilters, archiveFilters } from '../lib/listFilters';
import { AvatarMonogram, Card, CardHeader, PageHeader, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const recordTypes = ['Client', 'Service', 'Task', 'Follow-up', 'Invoice', 'Consultation'];
const recordLink = (path, id) => `${path}?record=${encodeURIComponent(id)}`;

function ActivityHistory() {
  const { t, formatDate } = useLanguage();
  const { photoByName } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/history');
  const [pages, setPages] = useState({ activities: [], nextBefore: undefined });
  const [paging, setPaging] = useState(false);
  const [pageError, setPageError] = useState('');
  const nextBefore = pages.nextBefore === undefined ? data?.nextBefore : pages.nextBefore;
  const loaded = [...(data?.activities ?? []), ...pages.activities];
  const list = useListFilters(activityFilters(loaded), { prefix: 'activity' });
  const entries = loaded.filter((item) => list.matches(item, [`${item.text} ${item.target}`]));

  async function loadMore() {
    if (paging || !nextBefore) return;
    setPaging(true);
    setPageError('');
    try {
      const page = await requestWorkspace(`/history?before=${encodeURIComponent(nextBefore)}`);
      setPages((previous) => ({ activities: [...previous.activities, ...page.activities], nextBefore: page.nextBefore ?? null }));
    } catch (cause) {
      setPageError(cause.message);
    } finally {
      setPaging(false);
    }
  }

  return (
    <Card as="section" aria-labelledby="activity-history-title" className="overflow-hidden">
      <CardHeader id="activity-history-title" title={t("Activity history")} description={t("Newest first.")} />
      <FilterBar list={list} placeholder="Search loaded activity" className="border-t" />
      {error && (
        <p className="mx-5 mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
          {t(error.message)} <button type="button" onClick={reload} className="ml-1 font-semibold underline">{t("Retry")}</button>
        </p>
      )}
      {loading && !data && <p className="px-5 py-12 text-center text-sm text-muted" role="status">{t("Loading activity…")}</p>}
      {data && !error && entries.length === 0 && <p className="px-5 py-12 text-center text-sm text-muted">{t("No activity matches your search.")}</p>}
      <ul className="divide-y divide-line-soft">
        {entries.map((item) => (
          <li key={item.id} className="flex items-start gap-3 px-5 py-3">
            <AvatarMonogram initials={item.initials} src={photoByName[item.actor]} bg={item.avatarBg} text={item.avatarText} size="circle" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-medium text-ink">{item.text}</p>
              <p className="break-words text-xs text-muted">
                {item.clientId ? <Link className="hover:text-brand-text hover:underline" to={`/clients/${encodeURIComponent(item.clientId)}`}>{item.target}</Link> : item.target}
              </p>
            </div>
            <time className="shrink-0 whitespace-nowrap pt-0.5 text-xs tabular-nums text-muted">{formatDate(item.time)}</time>
          </li>
        ))}
      </ul>
      {pageError && <p role="alert" className="px-5 py-3 text-sm text-danger">{t(pageError)}</p>}
      {nextBefore && (
        <div className="border-t border-line px-5 py-3">
          <SecondaryButton onClick={loadMore} disabled={paging}>{paging ? t("Loading activity…") : t("Load more activity")}</SecondaryButton>
        </div>
      )}
    </Card>
  );
}

function ArchivedRecords() {
  const { t, formatDate } = useLanguage();
  const { clients, engagements, tasks, communications, invoices, activeRole } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/reservations');
  // A booking keeps the company name typed then; its client may have been renamed since.
  const companyNames = new Map(clients.map((item) => [item.id, item.companyName]));
  const records = [
    ...clients.filter((item) => item.status === 'Inactive').map((item) => ({
      type: 'Client', id: item.id, clientId: item.id, clientName: item.companyName, title: item.companyName, detail: item.code, to: `/clients/${encodeURIComponent(item.id)}`, status: item.status,
    })),
    ...engagements.filter((item) => item.status === 'Completed').map((item) => ({
      type: 'Service', id: item.id, clientId: item.clientId, clientName: item.clientName, title: t(item.serviceName), detail: item.clientName, date: item.contractEnd,
      dateName: 'Contract end', status: item.status, to: `/services?progress=${encodeURIComponent(item.id)}`,
    })),
    ...tasks.filter((item) => item.status === 'Completed').map((item) => ({
      type: 'Task', id: item.id, clientId: item.clientId, clientName: item.clientName, title: item.title, detail: item.clientName, date: item.dueFullDate,
      dateName: 'Due date', status: item.status, to: recordLink('/tasks', item.id),
    })),
    ...communications.filter((item) => item.statusType === 'completed').map((item) => ({
      type: 'Follow-up', id: item.id, clientId: item.clientId, clientName: item.clientName, title: item.summary, detail: item.clientName, date: item.date,
      dateName: 'Logged', status: 'Completed', to: recordLink('/communications', item.id),
    })),
    ...invoices.filter((item) => item.balance <= 0).map((item) => ({
      type: 'Invoice', id: item.id, clientId: item.clientId, clientName: item.clientName, title: item.id, detail: item.clientName, date: item.issuedFullDate,
      dateName: 'Issued', status: 'Paid', to: recordLink('/billing', item.id),
    })),
    ...(data?.reservations ?? []).filter((item) => ['Converted', 'Closed'].includes(item.status)).map((item) => ({
      type: 'Consultation', id: item.id, clientId: item.clientId, clientName: companyNames.get(item.clientId) || item.companyName, title: item.companyName, detail: item.referenceId, date: item.createdAt,
      dateName: 'Submitted', status: item.status, variant: item.status === 'Converted' ? 'Completed' : 'Inactive',
      to: recordLink('/reservations', item.id),
    })),
  ];
  const list = useListFilters(archiveFilters(records, recordTypes.filter((type) => type !== 'Invoice' || activeRole.permissions.billingManage)));
  const type = list.picked(list.filters.find((filter) => filter.key === 'type'))?.value;
  const waiting = loading && !data && (!type || type === 'Consultation');
  const entries = records.filter((item) => list.matches(item, [`${item.title} ${item.detail} ${t(item.type)}`]))
    .sort((left, right) => dateKey(right.date).localeCompare(dateKey(left.date)) || left.title.localeCompare(right.title));

  return (
    <Card as="section" aria-labelledby="archived-records-title" className="overflow-hidden">
      <CardHeader id="archived-records-title" title={t("Archived records")}
        description={t("Inactive clients, finished services and tasks, paid invoices and past consultations. Newest first.")} />
      <FilterBar list={list} placeholder="Search archived records" summary={t`${entries.length} records`} className="border-t" />
      {error && (
        <p className="mx-5 mt-4 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-strong" role="status">
          {t("Past consultations could not be loaded.")} <button type="button" onClick={reload} className="ml-1 font-semibold underline">{t("Retry")}</button>
        </p>
      )}
      <SelectableList rows={entries} kind="archive" reload={reload} identify={r => r.type + ':' + r.id} describe={r => [r.title, r.detail, t(r.status)].filter(Boolean).join(' · ')}>
        {entries.length > 0 && (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col" className="cell-check"><SelectAllCheck /></th>
                  <th scope="col">{t("Record")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Type")}</th>
                  <th scope="col" className="hidden md:table-cell">{t("Date")}</th>
                  <th scope="col">{t("Status")}</th>
                  <th scope="col" className="cell-actions"><span className="sr-only">{t("Open")}</span></th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={`${entry.type}-${entry.id}`}>
                    <td className="cell-check"><RowCheck row={entry} /></td>
                    <td>
                      <Link to={entry.to} className="break-words font-semibold text-ink hover:text-brand-text hover:underline">{entry.title}</Link>
                      {entry.detail && <p className="break-words text-xs text-muted">{entry.detail}</p>}
                      <p className="text-xs text-muted sm:hidden">{t(entry.type)}</p>
                      {entry.date && <p className="text-xs text-muted md:hidden">{t(entry.dateName)} · {formatDate(entry.date, true, dateLabel(entry.date))}</p>}
                    </td>
                    <td className="hidden sm:table-cell">{t(entry.type)}</td>
                    <td className="hidden md:table-cell whitespace-nowrap">
                      {entry.date ? <><span className="tabular-nums">{formatDate(entry.date, true, dateLabel(entry.date))}</span><span className="block text-xs text-muted">{t(entry.dateName)}</span></> : '—'}
                    </td>
                    <td><StatusBadge label={entry.status} variant={entry.variant} /></td>
                    <td className="cell-actions">
                      <Link to={entry.to} aria-label={t`Open ${entry.title}`} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-tint hover:text-ink">
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SelectableList>
      {!entries.length && (
        <p className="px-5 py-12 text-center text-sm text-muted" role={waiting ? 'status' : undefined}>
          {waiting ? t("Loading consultations…") : t("No archived records match your filters.")}
        </p>
      )}
    </Card>
  );
}

export default function ArchivePage() {
  const { t } = useLanguage();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("History")}
        subtitle={t("Finished work, inactive clients, and everything the team did.")}
        actions={<Link to="/communications?view=chat&tab=archive" className="text-sm font-semibold text-brand-text hover:underline">{t("Open archived messages")}</Link>}
      />
      <ArchivedRecords />
      <ActivityHistory />
    </div>
  );
}
