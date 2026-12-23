import { useState } from 'react';
import FileBrowser from '../../components/files/FileBrowser';
import { Download, FileText, MessagesSquare } from 'lucide-react';
import FilterBar from '../../components/ui/FilterBar';
import { sentFileFilters } from '../../lib/listFilters';
import { useListFilters } from '../../lib/useListFilters';
import { PageHeader, SecondaryButton, StatusBadge } from '../../components/ui/Primitives';
import DeleteAction from '../../components/ui/DeleteAction';
import { useCrm } from '../../context/CrmContext';
import { downloadFile } from '../../lib/crmFiles';
import { dateKey, dateLabel, timestampKey } from '../../lib/dates';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { requestWorkspace } from '../../lib/workspaceApi';
import { useLanguage } from '../../locales/language';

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
  const [shared, setShared] = useState({ place: 'shared', folder: '' });
  const files = data?.files ?? [];
  const list = useListFilters(sentFileFilters(files, REVIEW_LABELS));
  const shown = files.filter((file) => list.matches(file, [`${file.fileName} ${file.title} ${t(file.title)} ${file.serviceName} ${t(file.serviceName)}`]));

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
      <section aria-label={t('Files')} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        {files.length > 0 && <FilterBar list={list} placeholder="Search files" searchClassName="sm:w-60" summary={t`${shown.length} files`} />}
        <div className="p-5">
        {loading && !data && <p className="py-8 text-center text-sm text-muted" role="status">{t('Loading files…')}</p>}
        {error && (
          <div className="rounded-xl bg-danger-soft p-4 text-sm text-danger" role="alert">
            {t('Your files could not be loaded.')}{' '}
            <button type="button" className="font-semibold underline" onClick={reload}>{t('Try again')}</button>
          </div>
        )}
        {data && !shown.length && (
          <p className="rounded-xl bg-brand-softer px-4 py-4 text-sm text-muted">
            {files.length ? t('No files match this filter.') : t('Files you upload to a checklist or send in Messages will appear here.')}
          </p>
        )}
        {shown.length > 0 && (
          <ul className="divide-y divide-line-soft">
            {shown.map((file) => {
              const Icon = file.kind === 'document' ? FileText : MessagesSquare;
              return (
                <li key={`${file.kind}:${file.id}`} className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-text">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink [overflow-wrap:anywhere]">{file.fileName}</p>
                    <p className="text-xs text-muted">
                      {file.kind === 'document'
                        ? t`For ${t(file.title)} · ${t(file.serviceName)}`
                        : t('Sent in Messages')}
                      {file.uploadedAt && <> · <UploadDate value={file.uploadedAt} /></>}
                      {file.fileSize && <> · <span className="whitespace-nowrap">{file.fileSize}</span></>}
                    </p>
                  </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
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
        </div>
      </section>

      {/* Files and folders our team shared with the company (crm/drive.py), to open and download. */}
      <section aria-labelledby="shared-files-heading" className="space-y-3">
        <h2 id="shared-files-heading" className="text-lg font-semibold text-ink">{t('Shared with you')}</h2>
        <FileBrowser portal place="shared" folder={shared.folder}
          onOpen={(location) => setShared({ place: 'shared', folder: location.folder || '' })} />
      </section>
    </div>
  );
}
