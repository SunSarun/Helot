import { Upload } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { useUnspottedUpload, useUploadSpot } from '../../lib/uploadProgress';

// Characters kept at the end of a long file name: its extension and a little before it.
const TAIL = 10;
// A name is never split before a combining mark or joiner, nor after a Khmer coeng or a joiner,
// so no letter loses its vowel sign or subscript consonant.
const JOINS_BACK = /\p{M}|\u200C|\u200D/u;
const JOINS_ON = /\u17D2|\u200D/u;

function splitName(name) {
  const chars = Array.from(name);
  if (chars.length <= TAIL + 6) return [name, ''];
  let cut = chars.length - TAIL;
  while (cut > 1 && (JOINS_BACK.test(chars[cut]) || JOINS_ON.test(chars[cut - 1]))) cut -= 1;
  return [chars.slice(0, cut).join(''), chars.slice(cut).join('')];
}

// A file name on one line. When it is too long it loses its middle, not its end, so the type stays
// readable: "Quarterly_VAT_Reconcil…D_v12.pdf". The full name is in the tooltip, and screen readers
// read it whole rather than as the two pieces on screen.
export function FileName({ name, className = '' }) {
  const [head, tail] = splitName(name || '');
  return (
    <span className={`flex min-w-0 ${className}`} title={name}>
      <span className="sr-only">{name}</span>
      <span aria-hidden="true" className="min-w-0 overflow-hidden text-ellipsis whitespace-pre">{head}</span>
      {tail && <span aria-hidden="true" className="shrink-0 whitespace-pre">{tail}</span>}
    </span>
  );
}

function statusLabel(t, percent) {
  return percent >= 100 ? t('Finishing upload…') : t`${percent}% uploaded`;
}

// "2 of 3 · 45% uploaded". Hidden copies of the longest labels hold the width, so nothing beside it
// shifts as the digits change. Screen readers get the same from the progress bar instead.
export function UploadStatus({ upload, className = '' }) {
  const { t } = useLanguage();
  const batch = (index) => (upload.count > 1 ? `${t`${index} of ${upload.count}`} · ` : '');
  return (
    <span className={`grid text-right tabular-nums ${className}`} aria-hidden="true">
      <span className="invisible col-start-1 row-start-1">{batch(upload.count)}{t`${100}% uploaded`}</span>
      <span className="invisible col-start-1 row-start-1">{batch(upload.count)}{t('Finishing upload…')}</span>
      <span className="col-start-1 row-start-1">{batch(upload.index + 1)}{statusLabel(t, upload.percent)}</span>
    </span>
  );
}

// The bar itself. The fill slides rather than resizes, and once every byte is sent a sheen runs
// across it while the server saves the file (index.css). Give it a position (relative or absolute)
// in `className`: the fill is placed inside it.
export function UploadTrack({ upload, className = '', fill = 'bg-brand' }) {
  const { t } = useLanguage();
  return (
    <span
      role="progressbar"
      aria-label={t`Uploading ${upload.name}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={upload.percent}
      aria-valuetext={statusLabel(t, upload.percent)}
      className={`upload-track block overflow-hidden ${className}`}
    >
      <span className={`upload-fill ${fill} ${upload.percent >= 100 ? 'upload-finishing' : ''}`}
        style={{ transform: `translateX(${upload.percent - 100}%)` }} />
    </span>
  );
}

// The progress of uploads to `target`, where they were started. It opens and closes smoothly instead of
// pushing the page about, and while it is on screen the card in the corner stays hidden. Space it with
// padding in `innerClassName` rather than margins, so the space opens and closes with it.
export function UploadSpot({ target, className = '', innerClassName = '' }) {
  const upload = useUploadSpot(target);
  if (!upload) return null;
  return (
    <div className={`upload-spot ${upload.ended ? 'upload-spot-closing' : ''} ${className}`}>
      <div className="min-h-0 overflow-hidden">
        <div className={innerClassName}>
          <div className="flex items-baseline gap-3 text-[11px] text-muted">
            <FileName name={upload.name} className="flex-1" />
            <UploadStatus upload={upload} className="shrink-0 font-semibold text-brand-text" />
          </div>
          <UploadTrack upload={upload} className="relative mt-1 h-1.5 rounded-full bg-tint" />
        </div>
      </div>
    </div>
  );
}

// A dashed box that picks a file. It shows the picked file's name on one line, and while a file for
// `target` uploads it shows the progress inside, without changing size.
export function UploadField({ target, name = '', hint, disabled = false, onChange, 'aria-label': ariaLabel, className = '' }) {
  const upload = useUploadSpot(target);
  const busy = Boolean(upload && !upload.ended);
  const shown = upload?.name || name;
  return (
    <label className={`relative flex min-w-0 items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-4 text-xs transition-colors ${busy || disabled ? 'cursor-default' : 'cursor-pointer hover:bg-brand-soft/40'} ${className}`}>
      <Upload size={16} className="shrink-0 text-brand-text" aria-hidden="true" />
      {shown ? <FileName name={shown} className="font-medium text-body" /> : <span className="font-semibold text-brand-text">{hint}</span>}
      {upload && <UploadStatus upload={upload} className="shrink-0 font-semibold text-brand-text" />}
      <input type="file" aria-label={ariaLabel} disabled={disabled || busy} className="sr-only focus-visible:not-sr-only" onChange={onChange} />
      {upload && <UploadTrack upload={upload} className="absolute inset-x-0 bottom-0 h-1 bg-tint" />}
    </label>
  );
}

// The card with the toasts, for an upload whose own spot is no longer on screen.
export function UploadProgress() {
  const { t } = useLanguage();
  const upload = useUnspottedUpload();
  if (!upload) return null;
  return (
    <div role="status" className={`toast rounded-xl border border-white/10 bg-inverse px-4 py-3 text-sm text-white shadow-lg ${upload.ended ? 'toast-leave' : ''}`}>
      <div className="flex items-baseline gap-3">
        <span className="sr-only">{t('Uploading…')}</span>
        <FileName name={upload.name} className="flex-1 font-medium" />
        <UploadStatus upload={upload} className="shrink-0 text-xs text-white/70" />
      </div>
      <UploadTrack upload={upload} className="relative mt-2 h-1.5 rounded-full bg-white/20" fill="bg-inverse-success" />
    </div>
  );
}
