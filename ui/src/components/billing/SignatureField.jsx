import { useEffect, useId, useRef, useState } from 'react';
import { Eraser, PenLine, Trash2, Upload } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { inlineFilePayload } from '../../lib/crmFiles';
import { NEW_SIGNATURE } from '../../lib/signature';
import { requestWorkspace } from '../../lib/workspaceApi';

const LINK = 'inline-flex items-center gap-1.5 text-xs font-semibold text-brand-text underline-offset-4 hover:underline disabled:opacity-50 cursor-pointer';
const PAPER = 'aspect-[3/1] w-full rounded-xl border border-line-strong bg-white';

// The box to sign in with a mouse, finger or pen. Ink is always dark on white, as it prints.
function SignaturePad({ onChange, disabled, label }) {
  const canvas = useRef(null);
  const last = useRef(null);
  const at = (event) => {
    const box = canvas.current.getBoundingClientRect();
    return [(event.clientX - box.left) * (canvas.current.width / box.width), (event.clientY - box.top) * (canvas.current.height / box.height)];
  };
  const draw = (event) => {
    if (!last.current) return;
    const pen = canvas.current.getContext('2d');
    const next = at(event);
    pen.strokeStyle = '#1b1530';
    pen.lineWidth = 6;
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    pen.beginPath();
    pen.moveTo(...last.current);
    pen.lineTo(...next);
    pen.stroke();
    last.current = next;
  };
  const start = (event) => {
    if (disabled || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = at(event);
    draw(event);
  };
  const end = () => {
    if (!last.current) return;
    last.current = null;
    onChange(canvas.current.toDataURL('image/png').split(',')[1]);
  };
  return <canvas ref={canvas} width={900} height={300} role="img" aria-label={label}
    className={`${PAPER} cursor-crosshair touch-none`}
    onPointerDown={start} onPointerMove={draw} onPointerUp={end} onPointerCancel={end} />;
}

// "Sign this PDF" for staff: a signature drawn, uploaded or kept from last time, printed above the
// name on their account. `signature` and its state setter `onChange` belong to the window (lib/signature.js).
export default function SignatureField({ signature, onChange, disabled = false }) {
  const { t } = useLanguage();
  const { activeUser, notify } = useCrm();
  const ids = useId();
  const file = useRef(null);
  const [kept, setKept] = useState(null);
  const [asked, setAsked] = useState(false);
  const [upload, setUpload] = useState('');
  const [round, setRound] = useState(0);
  const [removing, setRemoving] = useState(false);
  const on = Boolean(signature);
  const set = (changes) => onChange((current) => current && { ...current, ...changes });

  useEffect(() => {
    if (!on || asked) return undefined;
    const controller = new AbortController();
    requestWorkspace('/me/signature', 'GET', undefined, { signal: controller.signal }).then((result) => {
      setAsked(true);
      if (!result.signature) return;
      setKept(result.signature);
      // Something already drawn stays.
      onChange((current) => current && { ...current, kept: !current.image, title: current.title || result.signature.title });
    }).catch(() => { if (!controller.signal.aborted) setAsked(true); });
    return () => controller.abort();
  }, [on, asked, onChange]);

  function clear() {
    setUpload('');
    setRound((value) => value + 1);
    set({ image: '', kept: false });
  }

  async function pick(event) {
    const chosen = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!chosen) return;
    try {
      const { fileData } = await inlineFilePayload(chosen);
      setUpload(`data:${chosen.type};base64,${fileData}`);
      set({ image: fileData, kept: false });
    } catch (error) {
      notify(t(error.message), 'error');
    }
  }

  async function forget() {
    setRemoving(true);
    try {
      await requestWorkspace('/me/signature/remove', 'POST', {});
      setKept(null);
      clear();
      notify('Your saved signature is removed.');
    } catch (error) {
      notify(t(error.message), 'error');
    } finally {
      setRemoving(false);
    }
  }

  const busy = disabled || removing;
  return (
    <section className="rounded-xl border border-line p-3.5 text-sm">
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand" checked={on} disabled={busy}
          onChange={(event) => {
            setUpload('');
            onChange(event.target.checked ? { ...NEW_SIGNATURE, kept: Boolean(kept), title: kept?.title || '' } : null);
          }} />
        <span>
          <span className="block font-semibold text-ink">{t('Sign this PDF')}</span>
          <span className="block text-xs text-muted">{t`Your signature prints at the end, above ${activeUser.name}, with the date and time.`}</span>
        </span>
      </label>
      {on && (
        <div className="mt-3.5 space-y-3">
          {signature.kept && kept
            ? <img src={kept.image} alt={t('Your saved signature')} className={`${PAPER} object-contain p-3`} />
            : upload
              ? <img src={upload} alt={t('Your uploaded signature')} className={`${PAPER} object-contain p-3`} />
              : <SignaturePad key={round} disabled={busy} label={t('Sign here with a mouse, finger or pen')} onChange={(image) => set({ image, kept: false })} />}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {signature.kept ? <>
              <button type="button" className={LINK} disabled={busy} onClick={clear}><PenLine size={14} aria-hidden="true" />{t('Sign again')}</button>
              <button type="button" className={LINK} disabled={busy} onClick={forget}><Trash2 size={14} aria-hidden="true" />{t('Remove saved signature')}</button>
            </> : <>
              {!signature.image && <span className="text-xs text-muted">{t('Sign in the box, or upload a picture of your signature.')}</span>}
              {signature.image && <button type="button" className={LINK} disabled={busy} onClick={clear}><Eraser size={14} aria-hidden="true" />{t('Clear signature')}</button>}
              <button type="button" className={LINK} disabled={busy} onClick={() => file.current?.click()}><Upload size={14} aria-hidden="true" />{t('Upload a picture')}</button>
            </>}
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
          </div>
          <div>
            <label htmlFor={`${ids}-title`} className="mb-1.5 block text-xs font-semibold text-body">{t('Job title (optional)')}</label>
            <input id={`${ids}-title`} maxLength={80} disabled={busy} value={signature.title} onChange={(event) => set({ title: event.target.value })}
              placeholder={t('For example, Finance Manager')}
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none placeholder-placeholder focus:border-brand-border/40 focus:bg-surface" />
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-ink">
            <input type="checkbox" className="size-4 shrink-0 accent-brand" checked={signature.save} disabled={busy} onChange={(event) => set({ save: event.target.checked })} />
            {t(signature.kept ? 'Save this job title for next time' : 'Save this signature for next time')}
          </label>
        </div>
      )}
    </section>
  );
}
