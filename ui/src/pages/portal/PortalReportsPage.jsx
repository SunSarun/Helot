import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { downloadFile } from '../../lib/crmFiles';
import { timestampKey, dateLabel } from '../../lib/dates';
import { PageHeader, SearchInput, SecondaryButton, Modal } from '../../components/ui/Primitives';

export default function PortalReportsPage() {
  const { t, formatDate } = useLanguage();
  const { data, error, loading, reload } = useWorkspaceData('/portal/reports');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const reports = (data?.reports ?? []).filter((r) => [r.title, r.taskTitle, r.serviceName, r.authorName].some((v) => v.toLowerCase().includes(search.trim().toLowerCase())));
  const reportDate = (value) => formatDate(timestampKey(value), true, dateLabel(timestampKey(value)));
  return <div className="space-y-6">
    <PageHeader title={t('Reports')} subtitle={t('Completed work, results, and files shared by your agent.')} actions={<SecondaryButton onClick={reload}>{t('Refresh')}</SecondaryButton>} />
    <SearchInput value={search} onChange={setSearch} placeholder="Search reports" className="sm:max-w-sm" />
    {loading && !data && <p role="status">{t('Loading…')}</p>}
    {error && <div role="alert" className="rounded-xl bg-[#FCE9ED] p-4 text-sm text-[#A42843]">{t(error.message)} <button type="button" onClick={reload} className="underline">{t('Retry')}</button></div>}
    {data && !reports.length && <p className="rounded-2xl border border-[#ECE9F1] bg-white p-6 text-sm text-[#766E84]">{t('No reports yet. Your agent can share a report after completing a task.')}</p>}
    <ul className="grid gap-4 md:grid-cols-2">
      {reports.map((r) => <li key={r.id} className="rounded-2xl border border-[#ECE9F1] bg-white p-5">
        <div className="flex items-start gap-3">
          <FileText size={22} className="shrink-0 text-[#401457]" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="break-words font-bold text-[#1E1926]">{r.title}</h2>
            <p className="text-xs text-[#766E84]">{t(r.serviceName)} · {r.authorName} · {reportDate(r.publishedAt)}</p>
            <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-[#4E465C]">{r.summary}</p>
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
        <p className="text-xs text-[#766E84]">{reportDate(selected.publishedAt)} · {selected.taskTitle}</p>
        <div><h3 className="mb-2 font-bold text-[#1E1926]">{t('Work completed and results')}</h3><p className="whitespace-pre-wrap break-words text-[#4E465C]">{selected.summary}</p></div>
        {selected.nextSteps && <div><h3 className="mb-2 font-bold text-[#1E1926]">{t('Next steps')}</h3><p className="whitespace-pre-wrap break-words text-[#4E465C]">{selected.nextSteps}</p></div>}
        {selected.fileName && <SecondaryButton onClick={() => downloadFile(`/portal/reports/${selected.id}/attachment`)}><Download size={15} aria-hidden="true" />{selected.fileName} · {selected.fileSize}</SecondaryButton>}
      </div>
    </Modal>}
  </div>;
}
