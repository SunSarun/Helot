import { useEffect, useId, useState } from 'react';
import { Copy, ExternalLink, Link2, Share2, Unlink } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { linkUrl } from '../../lib/billingDocuments';
import { copyText } from '../../lib/clipboard';
import { requestWorkspace } from '../../lib/workspaceApi';
import { dateLabel, timestampKey } from '../../lib/dates';
import { Modal, PrimaryButton, SecondaryButton } from '../ui/Primitives';

const OUTLINE = 'inline-flex items-center justify-center gap-2 rounded-lg border border-danger-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';
const DANGER = 'inline-flex items-center justify-center gap-2 rounded-lg bg-danger-solid px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-danger-solid-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';

const WORDS = {
  invoice: {
    title: 'Share invoice', field: 'Invoice link', none: 'This invoice has no link yet.',
    about: 'Anyone with the link can view and download this invoice until the link expires. They always see the latest payments and balance.',
  },
  receipt: {
    title: 'Share receipt', field: 'Receipt link', none: 'This receipt has no link yet.',
    about: 'Anyone with the link can view and download this receipt until it expires.',
  },
  file: {
    title: 'Share file by link', field: 'File link', none: 'This file has no link yet.',
    about: 'Anyone with the link can open and download this file until the link expires. They do not need to sign in.',
  },
};

// The link of an invoice, a receipt or a file in Files (`kind`): anyone who has it opens the document until
// expiry, without signing in. Everyone who may share the document sees the same link, and stopping it turns
// it off for everyone. `basePath` is the document's API path, portal or staff; `number` is a file's name.
export default function ShareLinkDialog({ kind, basePath, number, onClose }) {
  const { t, formatDate } = useLanguage();
  const { notify } = useCrm();
  const field = useId();
  const words = WORDS[kind];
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

  const url = link ? linkUrl(kind, link) : '';
  const until = link ? timestampKey(link.expiresAt) : '';

  async function copy() {
    if (await copyText(url, t('Copy this link'))) notify('Link copied.');
  }

  async function share() {
    try {
      await navigator.share({ title: kind === 'file' ? number : kind === 'invoice' ? t`Invoice ${number}` : t`Receipt ${number}`, url });
    } catch (failure) {
      if (failure?.name !== 'AbortError') copy();
    }
  }

  return (
    <Modal open onClose={onClose} title={t(words.title)} subtitle={number}>
      <div className="space-y-4 text-sm">
        <p className="text-muted">{t(words.about)}</p>
        {link === undefined ? !error && <p role="status" className="text-muted">{t('Loading…')}</p> : link ? <>
          <div>
            <label htmlFor={field} className="mb-1.5 block text-xs font-semibold text-body">{t(words.field)}</label>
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
              <p className="font-semibold text-danger">{t('Stop sharing this link?')}</p>
              <p className="text-muted">{t('The link stops working for everyone who has it. You can make a new link later.')}</p>
              <div className="flex flex-wrap justify-end gap-2">
                <SecondaryButton onClick={() => setStopping(false)} disabled={busy}>{t('Cancel')}</SecondaryButton>
                <button type="button" disabled={busy} onClick={() => send(`${basePath}/link/stop`, 'The link is turned off.')} className={DANGER}>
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
            <p className="text-body">{t(words.none)}</p>
            <PrimaryButton disabled={busy} onClick={() => send(`${basePath}/link`, 'Link ready. Copy it and send it to anyone who needs it.')}>
              <Link2 size={15} aria-hidden="true" />{t(busy ? 'Creating link…' : 'Create link')}
            </PrimaryButton>
          </div>
        )}
        {error && <p role="alert" className="text-danger">{t(error)}</p>}
      </div>
    </Modal>
  );
}
