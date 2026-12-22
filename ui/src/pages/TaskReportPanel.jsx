import { useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { downloadFile, filePayload } from '../lib/crmFiles';
import { startUpload } from '../lib/uploadProgress';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';
import { FileName, UploadSpot } from '../components/ui/UploadProgress';

const input = 'mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm font-normal text-ink';

export default function TaskReportPanel({ task }) {
  const { t } = useLanguage();
  const { notify } = useCrm();
  const { data, error: loadError, reload, loading } = useWorkspaceData(`/tasks/${encodeURIComponent(task.id)}/report`);
  const [title, setTitle] = useState(task.title);
  const [summary, setSummary] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const report = data?.report;

  const uploadTarget = `report:${task.id}`;

  async function share() {
    if (saving || !title.trim() || !summary.trim()) return;
    setSaving(true);
    setError('');
    const progress = file && startUpload(uploadTarget, [file]);
    try {
      const attachment = file ? await filePayload(file, progress.step(file)) : {};
      await requestWorkspace(`/tasks/${encodeURIComponent(task.id)}/report`, 'POST', { title, summary, nextSteps, ...attachment });
      reload();
      notify('Report shared with the client.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); progress?.end(); }
  }

  return (
    <section className="space-y-3 rounded-xl border border-line bg-inset p-4" aria-label={t('Client report')}>
      <div>
        <h3 className="text-sm font-semibold text-ink">{t('Client report')}</h3>
        <p className="mt-1 text-xs text-muted">{t('Share the completed work and results with the client. Internal task notes are not included.')}</p>
      </div>
      {loading && !data && <p role="status" className="text-xs text-muted">{t('Loading…')}</p>}
      {loadError && <div role="alert" className="text-xs text-danger">{t(loadError.message)} <button type="button" className="underline" onClick={reload}>{t('Retry')}</button></div>}
      {report ? <div className="space-y-2 text-sm text-body">
        <p className="font-semibold text-success">{t('Shared with client')}</p>
        <p className="font-bold text-ink">{report.title}</p>
        <p className="whitespace-pre-wrap break-words">{report.summary}</p>
        {report.nextSteps && <p className="whitespace-pre-wrap break-words">{report.nextSteps}</p>}
        {report.fileName && <SecondaryButton onClick={() => downloadFile(`/task-reports/${report.id}/attachment`)} className="max-w-full"><FileName name={report.fileName} /></SecondaryButton>}
      </div> : data && <fieldset disabled={saving} className="space-y-3">
        <label className="block text-xs font-semibold text-body">{t('Report title')}<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={input} /></label>
        <label className="block text-xs font-semibold text-body">{t('Work completed and results')}<textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={5} maxLength={10000} className={input} /></label>
        <label className="block text-xs font-semibold text-body">{t('Next steps (optional)')}<textarea value={nextSteps} onChange={(e) => setNextSteps(e.target.value)} rows={2} maxLength={2000} className={input} /></label>
        <label className="block text-xs font-semibold text-body">{t('Report attachment (optional)')}<input type="file" className={input} onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
        <UploadSpot target={uploadTarget} className="mb-0" innerClassName="pb-3" />
        {error && <p role="alert" className="text-xs text-danger">{t(error)}</p>}
        <PrimaryButton disabled={!title.trim() || !summary.trim() || saving} onClick={share}>{t(saving ? 'Sharing…' : 'Share report with client')}</PrimaryButton>
      </fieldset>}
    </section>
  );
}
