import { useState } from 'react';
import { Copy, Link2 } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { linkUrl } from '../../lib/billingDocuments';
import { copyText } from '../../lib/clipboard';
import { dateLabel, timestampKey } from '../../lib/dates';
import { SecondaryButton } from '../ui/Primitives';
import ShareLinkDialog from '../billing/ShareLinkDialog';

const SMALL = 'h-8 px-2.5! py-0! text-xs!';

// The share link of a row in Files: a file (`kind` "file"), an invoice or a receipt. Copies the link it has,
// or opens the window that makes one. `button` is the list's icon button style; `onChange` runs after that
// window closes.
export function LinkButtons({ kind, link, name, basePath, button, onChange }) {
  const { t } = useLanguage();
  const { notify } = useCrm();
  const [open, setOpen] = useState(false);

  async function copy() {
    if (await copyText(linkUrl(kind, link), t('Copy this link'))) notify('Link copied.');
  }

  return <>
    {link ? <>
      <SecondaryButton className={SMALL} aria-label={t`Copy link to ${name}`} onClick={copy}>
        <Copy size={14} aria-hidden="true" />{t('Copy link')}
      </SecondaryButton>
      <button type="button" className={button} onClick={() => setOpen(true)} aria-label={t`Share link to ${name}`} title={t('Share link')}>
        <Link2 size={15} aria-hidden="true" />
      </button>
    </> : (
      <SecondaryButton className={SMALL} aria-label={t`Share link to ${name}`} onClick={() => setOpen(true)}>
        <Link2 size={14} aria-hidden="true" />{t('Share link')}
      </SecondaryButton>
    )}
    {open && <ShareLinkDialog kind={kind} basePath={basePath} number={name} onClose={() => { setOpen(false); onChange(); }} />}
  </>;
}

export function LinkChip({ link }) {
  const { t, formatDate } = useLanguage();
  if (!link) return null;
  const until = timestampKey(link.expiresAt);
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[10.5px] font-semibold text-success">
      <Link2 size={11} aria-hidden="true" className="shrink-0" /><span className="truncate">{t`Link works until ${formatDate(until, true, dateLabel(until))}`}</span>
    </span>
  );
}
