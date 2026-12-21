import { useEffect } from 'react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';

// A light progress bar for the place where the file was chosen. At 100% the browser has
// sent everything and the server is still saving the file.
export function ProgressBar({ percent, name = '', className = '' }) {
  const { t } = useLanguage();
  const done = percent >= 100;
  const label = done ? t('Finishing upload…') : t`${percent}% uploaded`;
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex items-baseline justify-between gap-2 text-[11px] text-[#665D74]">
        {name && <span className="min-w-0 truncate">{name}</span>}
        <span className="ml-auto shrink-0 font-semibold tabular-nums text-[#4F2170]">{label}</span>
      </div>
      <div
        role="progressbar"
        aria-label={name ? t`Uploading ${name}` : t('Upload progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={label}
        className="upload-track mt-1 h-1.5 overflow-hidden rounded-full bg-[#F1EFF5]"
      >
        <div className={`h-full rounded-full bg-[#5E257E] transition-[width] duration-200 ${done ? 'animate-pulse' : ''}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

// Shows the progress of an upload started for `target` (a record ID or form name) right
// where it was started. While it is on screen, the card in the corner stays hidden.
export function InlineUploadProgress({ target, className = '' }) {
  const { uploadProgress, showUploadAt } = useCrm();
  useEffect(() => showUploadAt(target), [showUploadAt, target]);
  if (!uploadProgress || uploadProgress.target !== target) return null;
  return <ProgressBar percent={uploadProgress.percent} name={uploadProgress.name} className={className} />;
}

// Fallback progress card with the toasts, for uploads whose own spot is no longer on screen.
export function UploadProgress() {
  const { t } = useLanguage();
  const { uploadProgress, inlineUploads } = useCrm();
  if (!uploadProgress || inlineUploads.includes(uploadProgress.target)) return null;
  const { name, percent } = uploadProgress;
  return (
    <div role="status" className="rounded-xl border border-white/10 bg-[#261B30] px-4 py-3 text-sm text-white shadow-lg">
      <p className="truncate">{t`Uploading ${name}`}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-300 transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-white/70">{percent === 100 ? t('Finishing upload…') : t`${percent}% uploaded`}</p>
    </div>
  );
}
