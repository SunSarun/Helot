import { useMemo, useState } from 'react';
import FileBrowser from '../../components/files/FileBrowser';
import { Download, FileText, MessagesSquare } from 'lucide-react';
import { PageHeader, SearchInput, SecondaryButton, StatusBadge } from '../../components/ui/Primitives';
import DeleteAction from '../../components/ui/DeleteAction';
import { useCrm } from '../../context/CrmContext';
import { downloadFile } from '../../lib/crmFiles';
import { dateKey, dateLabel, timestampKey } from '../../lib/dates';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { requestWorkspace } from '../../lib/workspaceApi';
import { useLanguage } from '../../locales/language';

const FILTERS = [
  { id: 'all', label: 'All files' },
  { id: 'document', label: 'Checklist uploads' },
  { id: 'message', label: 'Sent in messages' },
];

// What the customer sees for a checklist file's review status.
const REVIEW_LABELS = { Pending: 'Awaiting review', Received: 'Received', Missing: 'Needs a new file' };

function UploadDate({ value }) {
  const { formatDate } = useLanguage();
  const key = value?.includes('T') ? timestampKey(value) : dateKey(value);
  return key ? <time dateTime={key}>{formatDate(key, true, dateLabel(key))}</time> : null;
}

export function PortalFilesPage() {
  const { t } = useLanguage();
  const { notify, refresh } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/portal/files');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [shared, setShared] = useState({ place: 'shared', folder: '' });
  const files = useMemo(() => data?.files ?? [], [data]);

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    return files.filter((file) => (filter === 'all' || file.kind === filter) && (!query
      || `${file.fileName} ${file.title} ${t(file.title)} ${file.serviceName} ${t(file.serviceName)}`.toLowerCase().includes(query)));
  }, [files, filter, search, t]);

  const download = (file) => downloadFile(`/portal/files/${file.kind}/${encodeURIComponent(file.id)}`);

  const remove = async (file) => {
    try {
      await requestWorkspace(`/portal/files/${file.kind}/${encodeURIComponent(file.id)}/delete`, 'POST');
    } catch (failure) {
      if (failure.status === 401) refresh();
      throw failure;
    }
    notify('File deleted.');
    reload();
    // A withdrawn checklist upload changes the document list in the portal snapshot too.
    if (file.kind === 'document') refresh();
    return true;
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('Files')} subtitle={t('Files you sent us, and files we shared with you.')} />
      <section aria-label={t('Files')} className="rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="group" aria-label={t('Show')} className="flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${filter === item.id
                  ? 'border-[#401457] bg-[#401457] text-white' : 'border-[#E5E1ED] text-[#4E465C] hover:bg-[#F3ECF8]'}`}>
                {t(item.label)}
              </button>
            ))}
          </div>
          <SearchInput value={search} onChange={setSearch} placeholder={t('Search files')} className="sm:w-60" />
        </div>

        {loading && !data && <p className="py-8 text-center text-sm text-[#665D74]" role="status">{t('Loading files…')}</p>}
        {error && (
          <div className="rounded-xl bg-[#FCE9ED] p-4 text-sm text-[#A42843]" role="alert">
            {t('Your files could not be loaded.')}{' '}
            <button type="button" className="font-semibold underline" onClick={reload}>{t('Try again')}</button>
          </div>
        )}
        {data && !shown.length && (
          <p className="rounded-xl bg-[#F8F5FB] px-4 py-4 text-sm text-[#665D74]">
            {files.length ? t('No files match this filter.') : t('Files you upload to a checklist or send in Messages will appear here.')}
          </p>
        )}
        {shown.length > 0 && (
          <ul className="divide-y divide-[#F1EFF5]">
            {shown.map((file) => {
              const Icon = file.kind === 'document' ? FileText : MessagesSquare;
              return (
                <li key={`${file.kind}:${file.id}`} className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F3ECF8] text-[#5B2B79]">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-[#1E1926] [overflow-wrap:anywhere]">{file.fileName}</p>
                    <p className="text-xs text-[#766E84]">
                      {file.kind === 'document'
                        ? t`For ${t(file.title)} · ${t(file.serviceName)}`
                        : t('Sent in Messages')}
                      {file.uploadedAt && <> · <UploadDate value={file.uploadedAt} /></>}
                      {file.fileSize && <> · <span className="whitespace-nowrap">{file.fileSize}</span></>}
                    </p>
                  </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 sm:pl-0 pl-13">
                    {file.kind === 'document' && <StatusBadge label={REVIEW_LABELS[file.status] || file.status} variant={file.status} />}
                    <SecondaryButton onClick={() => download(file)} aria-label={t`Download ${file.fileName}`}>
                      <Download size={15} aria-hidden="true" />{t('Download')}
                    </SecondaryButton>
                    {file.canDelete && (
                      <DeleteAction compact name={file.fileName} onDelete={() => remove(file)} className="h-10! w-10!"
                        message={t(file.kind === 'document'
                          ? 'Our team has not reviewed this file yet. Deleting it removes it from the checklist so you can upload the right file. The data stays in our records.'
                          : 'The file and the message it was sent with disappear for everyone. The data stays in our records.')} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Files and folders our team shared with the company (crm/drive.py), to open and download. */}
      <section aria-labelledby="shared-files-heading" className="space-y-3">
        <h2 id="shared-files-heading" className="text-lg font-bold text-[#1E1926]">{t('Shared with you')}</h2>
        <FileBrowser portal place="shared" folder={shared.folder}
          onOpen={(location) => setShared({ place: 'shared', folder: location.folder || '' })} />
      </section>
    </div>
  );
}
