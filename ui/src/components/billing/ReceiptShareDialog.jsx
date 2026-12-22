import { useEffect, useId, useState } from 'react';
import { Copy, ExternalLink, Link2, Share2, Unlink } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { requestWorkspace } from '../../lib/workspaceApi';
import { dateLabel, timestampKey } from '../../lib/dates';
import { Modal, PrimaryButton, SecondaryButton } from '../ui/Primitives';

const OUTLINE = 'inline-flex items-center justify-center gap-2 rounded-lg border border-danger-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';
const DANGER = 'inline-flex items-center justify-center gap-2 rounded-lg bg-danger-solid px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-danger-solid-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';

// A receipt's link: anyone who has it opens the receipt and its PDF until expiry, without
// signing in. The company and its billing staff see the same link, and stopping it turns
// it off for everyone. `basePath` is the receipt's API path, portal or staff.
export default function ReceiptShareDialog({ basePath, receiptNumber, onClose }) {
  const { t, formatDate } = useLanguage();
  const { notify } = useCrm();
  const field = useId();
  const [link, setLink] = useState();
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    requestWorkspace(`${basePath}/link`, 'GET', undefined, { signal: controller.signal })
      .then((result) => setLink(result.link))
      .catch((failure) => {
        if (controller.signal.aborted) return;
        setError(failure.message);
        setLink(undefined);
      });
    return () => controller.abort();
  }, [basePath]);

  async function send(path, done) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setLink((await requestWorkspace(path, 'POST', {})).link);
      setStopping(false);
      notify(done);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const url = link ? `${window.location.origin}/receipt/${link.token}` : '';
  const until = link ? timestampKey(link.expiresAt) : '';

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      notify('Receipt link copied.');
    } catch {
      window.prompt(t('Copy this receipt link'), url);
    }
  }

  async function share() {
    try {
      await navigator.share({ title: t`Receipt ${receiptNumber}`, url });
    } catch (failure) {
      if (failure?.name !== 'AbortError') copy();
    }
  }

  return (
    <Modal open onClose={onClose} title={t('Share receipt')} subtitle={receiptNumber}>
      <div className="space-y-4 text-sm">
        <p className="text-muted">{t('Anyone with the link can view and download this receipt until it expires.')}</p>
        {link === undefined ? !error && <p role="status" className="text-muted">{t('Loading…')}</p> : link ? <>
          <div>
            <label htmlFor={field} className="mb-1.5 block text-xs font-semibold text-body">{t('Receipt link')}</label>
            <input id={field} readOnly value={url} onFocus={(event) => event.target.select()}
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand-border/40" />
            <p className="mt-1.5 text-xs text-muted">{t`Works until ${formatDate(until, true, dateLabel(until))}`} · {t`Made by ${link.createdBy}`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton onClick={copy}><Copy size={15} aria-hidden="true" />{t('Copy link')}</PrimaryButton>
            {typeof navigator.share === 'function' && <SecondaryButton onClick={share}><Share2 size={15} aria-hidden="true" />{t('Share…')}</SecondaryButton>}
            <a href={url} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-brand-text hover:bg-brand-soft">
              <ExternalLink size={15} aria-hidden="true" />{t('Open link')}
            </a>
          </div>
          {stopping ? (
            <div role="group" aria-label={t('Stop sharing')} className="space-y-3 rounded-lg border border-danger-line bg-danger-soft p-3">
              <p className="font-semibold text-danger">{t('Stop sharing this receipt?')}</p>
              <p className="text-muted">{t('The link stops working for everyone who has it. You can make a new link later.')}</p>
              <div className="flex flex-wrap justify-end gap-2">
                <SecondaryButton onClick={() => setStopping(false)} disabled={busy}>{t('Cancel')}</SecondaryButton>
                <button type="button" disabled={busy} onClick={() => send(`${basePath}/link/stop`, 'The receipt link is turned off.')} className={DANGER}>
                  <Unlink size={15} aria-hidden="true" />{t(busy ? 'Stopping…' : 'Stop sharing')}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end border-t border-line pt-4">
              <button type="button" onClick={() => { setStopping(true); setError(''); }} className={OUTLINE}>
                <Unlink size={15} aria-hidden="true" />{t('Stop sharing')}
              </button>
            </div>
          )}
        </> : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas p-4">
            <p className="text-body">{t('This receipt has no link yet.')}</p>
            <PrimaryButton disabled={busy} onClick={() => send(`${basePath}/link`, 'Receipt link ready. Copy it and send it to anyone who needs the receipt.')}>
              <Link2 size={15} aria-hidden="true" />{t(busy ? 'Creating link…' : 'Create link')}
            </PrimaryButton>
          </div>
        )}
        {error && <p role="alert" className="text-danger">{t(error)}</p>}
      </div>
    </Modal>
  );
}
