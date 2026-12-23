import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { downloadFile } from '../../lib/crmFiles';
import { timestampKey, dateLabel } from '../../lib/dates';
import FilterBar from '../../components/ui/FilterBar';
import { reportFilters } from '../../lib/listFilters';
import { useListFilters } from '../../lib/useListFilters';
import { Card, PageHeader, SecondaryButton, Modal } from '../../components/ui/Primitives';

export default function PortalReportsPage() {
  const { t, formatDate } = useLanguage();
  const { data, error, loading, reload } = useWorkspaceData('/portal/reports');
  const [selected, setSelected] = useState(null);
  const all = data?.reports ?? [];
  const list = useListFilters(reportFilters(all));
  const reports = all.filter((r) => list.matches(r, [r.title, r.taskTitle, r.serviceName, t(r.serviceName), r.authorName, r.summary]));
  const reportDate = (value) => formatDate(timestampKey(value), true, dateLabel(timestampKey(value)));
  return <div className="space-y-6">
    <PageHeader title={t('Reports')} subtitle={t('Completed work, results, and files shared by your agent.')} actions={<SecondaryButton onClick={reload}>{t('Refresh')}</SecondaryButton>} />
    {all.length > 0 && <Card><FilterBar list={list} bordered={false} placeholder="Search reports" searchClassName="sm:w-60" summary={t`${reports.length} reports`} /></Card>}
    {loading && !data && <p role="status">{t('Loading…')}</p>}
    {error && <div role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-danger">{t(error.message)} <button type="button" onClick={reload} className="underline">{t('Retry')}</button></div>}
    {data && !reports.length && <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">{t(all.length ? 'No reports match your filters.' : 'No reports yet. Your agent can share a report after completing a task.')}</p>}
    <ul className="grid gap-4 md:grid-cols-2">
      {reports.map((r) => <li key={r.id} className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <FileText size={22} className="shrink-0 text-brand-text" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="break-words font-semibold text-ink">{r.title}</h2>
            <p className="text-xs text-muted">{t(r.serviceName)} · {r.authorName} · {reportDate(r.publishedAt)}</p>
            <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-body">{r.summary}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <SecondaryButton onClick={() => setSelected(r)}>{t('View report')}</SecondaryButton>
              {r.fileName && <SecondaryButton onClick={() => downloadFile(`/portal/reports/${r.id}/attachment`)}><Download size={14} aria-hidden="true" />{t('Download')}</SecondaryButton>}
            </div>
          </div>
        </div>
      </li>)}
    </ul>
    {selected && <Modal open onClose={() => setSelected(null)} title={selected.title} subtitle={`${t(selected.serviceName)} · ${selected.authorName}`} maxWidth="max-w-2xl">
      <div className="space-y-5 text-sm">
        <p className="text-xs text-muted">{reportDate(selected.publishedAt)} · {selected.taskTitle}</p>
        <div><h3 className="mb-2 font-semibold text-ink">{t('Work completed and results')}</h3><p className="whitespace-pre-wrap break-words text-body">{selected.summary}</p></div>
        {selected.nextSteps && <div><h3 className="mb-2 font-semibold text-ink">{t('Next steps')}</h3><p className="whitespace-pre-wrap break-words text-body">{selected.nextSteps}</p></div>}
        {selected.fileName && <SecondaryButton onClick={() => downloadFile(`/portal/reports/${selected.id}/attachment`)}><Download size={15} aria-hidden="true" />{selected.fileName} · {selected.fileSize}</SecondaryButton>}
      </div>
    </Modal>}
  </div>;
}
