import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { dateKey, dateLabel } from '../lib/dates';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { useLanguage } from '../locales/language';
import { AvatarMonogram, FilterSelect, PageHeader, SearchInput, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const recordTypes = ['Client', 'Service', 'Task', 'Follow-up', 'Invoice', 'Consultation'];
const recordFilters = [{ value: '', label: 'All records' }, ...recordTypes.map((type) => ({ value: type, label: type }))];
const recordLink = (path, id) => `${path}?record=${encodeURIComponent(id)}`;

function ActivityHistory() {
  const { t, formatDate } = useLanguage();
  const { photoByName } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/history');
  const [search, setSearch] = useState('');
  const [pages, setPages] = useState({ activities: [], nextBefore: undefined });
  const [paging, setPaging] = useState(false);
  const [pageError, setPageError] = useState('');
  const nextBefore = pages.nextBefore === undefined ? data?.nextBefore : pages.nextBefore;
  const query = search.trim().toLowerCase();
  const entries = [...(data?.activities ?? []), ...pages.activities]
    .filter((item) => `${item.text} ${item.target}`.toLowerCase().includes(query));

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
    <section className="rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-bold text-[#1E1926]">{t("Activity history")}</h2>
        <SearchInput value={search} onChange={setSearch} placeholder={t("Search loaded activity")} className="sm:w-64" />
      </div>
      {error && (
        <p className="mt-4 rounded-lg bg-[#FCE9ED] px-3 py-2 text-sm text-[#A42843]" role="alert">
          {t(error.message)} <button type="button" onClick={reload} className="ml-1 font-semibold underline">{t("Retry")}</button>
        </p>
      )}
      {loading && <p className="mt-4 text-sm text-[#766E84]" role="status">{t("Loading activity…")}</p>}
      {!loading && !error && entries.length === 0 && <p className="mt-4 text-sm text-[#766E84]">{t("No activity matches your search.")}</p>}
      <ul className="mt-4 divide-y divide-[#F1EFF5]">
        {entries.map((item) => (
          <li key={item.id} className="flex items-start gap-3 py-3">
            <AvatarMonogram initials={item.initials} src={photoByName[item.actor]} bg={item.avatarBg} text={item.avatarText} size="circle" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold text-[#1E1926]">{item.text}</p>
              <p className="break-words text-xs text-[#766E84]">
                {item.clientId ? <Link className="hover:underline" to={`/clients/${encodeURIComponent(item.clientId)}`}>{item.target}</Link> : item.target}
                {' · '}{formatDate(item.time)}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {pageError && <p role="alert" className="py-3 text-sm text-[#A42843]">{t(pageError)}</p>}
      {nextBefore && <SecondaryButton onClick={loadMore} className="mt-3" disabled={paging}>{paging ? t("Loading activity…") : t("Load more activity")}</SecondaryButton>}
    </section>
  );
}

function ArchivedRecords() {
  const { t, formatDate } = useLanguage();
  const { clients, engagements, tasks, communications, invoices, activeRole } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/reservations');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const query = search.trim().toLowerCase();
  const filters = recordFilters.filter(({ value }) => value !== 'Invoice' || activeRole.permissions.billingManage);
  const entries = [
    ...clients.filter((item) => item.status === 'Inactive').map((item) => ({
      type: 'Client', id: item.id, title: item.companyName, detail: item.code, to: `/clients/${encodeURIComponent(item.id)}`, status: item.status,
    })),
    ...engagements.filter((item) => item.status === 'Completed').map((item) => ({
      type: 'Service', id: item.id, title: t(item.serviceName), detail: item.clientName, date: item.contractEnd,
      dateName: 'Contract end', status: item.status, to: `/services?progress=${encodeURIComponent(item.id)}`,
    })),
    ...tasks.filter((item) => item.status === 'Completed').map((item) => ({
      type: 'Task', id: item.id, title: item.title, detail: item.clientName, date: item.dueFullDate,
      dateName: 'Due date', status: item.status, to: recordLink('/tasks', item.id),
    })),
    ...communications.filter((item) => item.statusType === 'completed').map((item) => ({
      type: 'Follow-up', id: item.id, title: item.summary, detail: item.clientName, date: item.date,
      dateName: 'Date', status: 'Completed', to: recordLink('/communications', item.id),
    })),
    ...invoices.filter((item) => item.balance <= 0).map((item) => ({
      type: 'Invoice', id: item.id, title: item.id, detail: item.clientName, date: item.issuedFullDate,
      dateName: 'Issued', status: 'Paid', to: recordLink('/billing', item.id),
    })),
    ...(data?.reservations ?? []).filter((item) => ['Converted', 'Closed'].includes(item.status)).map((item) => ({
      type: 'Consultation', id: item.id, title: item.companyName, detail: item.referenceId, date: item.createdAt,
      dateName: 'Submitted', status: item.status, variant: item.status === 'Converted' ? 'Completed' : 'Inactive',
      to: recordLink('/reservations', item.id),
    })),
  ].filter((item) => (!kind || item.type === kind) && `${item.title} ${item.detail} ${t(item.type)}`.toLowerCase().includes(query))
    .sort((left, right) => dateKey(right.date).localeCompare(dateKey(left.date)) || left.title.localeCompare(right.title));

  return (
    <section className="rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-bold text-[#1E1926]">{t("Archived records")}</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <SearchInput value={search} onChange={setSearch} placeholder={t("Search archived records")} className="sm:w-56" />
          <FilterSelect value={kind} onChange={setKind} options={filters} label="Record type" />
        </div>
      </div>
      {error && (
        <p className="mt-4 rounded-lg bg-[#FDF4E3] px-3 py-2 text-sm text-[#76480D]" role="status">
          {t("Past consultations could not be loaded.")} <button type="button" onClick={reload} className="ml-1 font-semibold underline">{t("Retry")}</button>
        </p>
      )}
      <SelectableList rows={entries} kind="archive" reload={reload} identify={r => r.type + ':' + r.id} describe={r => [r.title, r.detail, t(r.status)].filter(Boolean).join(' · ')}>
        <ul className="mt-4 divide-y divide-[#F1EFF5]">
          {entries.map((entry) => (
            <li className="flex items-center gap-3" key={`${entry.type}-${entry.id}`}>
              <RowCheck row={entry} />
              <Link to={entry.to} className="flex flex-1 flex-wrap items-start justify-between gap-2 rounded-lg py-3 hover:bg-[#FAF9FC]">
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block text-xs text-[#766E84]">{t(entry.type)}</span>
                  <span className="block break-words text-sm font-semibold text-[#1E1926]">{entry.title}</span>
                  {entry.detail && <span className="block break-words text-xs text-[#766E84]">{entry.detail}</span>}
                </span>
                <span className="flex flex-wrap items-center gap-2 sm:gap-4">
                  {entry.date && <span className="text-xs text-[#766E84]">{t(entry.dateName)} · {formatDate(entry.date, true, dateLabel(entry.date))}</span>}
                  <StatusBadge label={entry.status} variant={entry.variant} />
                  <ArrowUpRight size={16} className="text-[#665D74]" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </SelectableList>
      {!entries.length && (
        <p className="mt-4 text-sm text-[#766E84]" role={loading ? 'status' : undefined}>
          {loading && (!kind || kind === 'Consultation') ? t("Loading consultations…") : t("No archived records match your filters.")}
        </p>
      )}
    </section>
  );
}

export default function ArchivePage() {
  const { t } = useLanguage();
  return (
    <div className="space-y-5">
      <PageHeader
        title={t("History")}
        subtitle={t("Finished work, inactive clients, and everything the team did.")}
        actions={<Link to="/communications?view=chat&tab=archive" className="text-sm font-semibold text-[#401457] hover:underline">{t("Open archived messages")}</Link>}
      />
      <ArchivedRecords />
      <ActivityHistory />
    </div>
  );
}
