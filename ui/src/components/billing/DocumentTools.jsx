import { useState } from 'react';
import { CircleAlert, Copy, FileText, Link2, LoaderCircle } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { linkUrl, MAX_DOCUMENTS } from '../../lib/billingDocuments';
import { copyText } from '../../lib/clipboard';
import { formatMoney } from '../../lib/money';
import { requestWorkspace } from '../../lib/workspaceApi';
import { Modal, PrimaryButton, SecondaryButton } from '../ui/Primitives';
import PdfDialog from './PdfDialog';

const BUTTON = 'inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink hover:bg-canvas cursor-pointer';

// Links to several invoices or receipts at once, as one text to paste, with each client's links together.
function LinksDialog({ documents, onClose }) {
  const { t } = useLanguage();
  const { notify } = useCrm();
  const [chosen] = useState(documents);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const clients = new Map();
  for (const item of chosen) clients.set(item.clientId, [...(clients.get(item.clientId) || []), item]);
  const tooMany = chosen.length > MAX_DOCUMENTS;

  async function create() {
    setBusy(true);
    setProblem('');
    const blocks = [];
    try {
      for (const items of clients.values()) {
        const lines = [items[0].clientName];
        blocks.push(lines);
        for (const item of items) {
          // An invoice or receipt that already has a working link keeps it.
          const { link } = await requestWorkspace(`${item.basePath}/link`, 'POST', {});
          const name = item.kind === 'invoice' ? t`Invoice ${item.number}` : t`Receipt ${item.number}`;
          lines.push(`${name} · ${formatMoney(item.amount)}\n${linkUrl(item.kind, link)}`);
        }
      }
    } catch (error) {
      setProblem(error.message);
    }
    setText(blocks.filter((lines) => lines.length > 1).map((lines) => lines.join('\n')).join('\n\n'));
    setBusy(false);
  }

  async function copy() {
    if (await copyText(text, t('Copy these links'))) notify('Links copied.');
  }

  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} title={t('Share links')} subtitle={t`${chosen.length} selected`}>
      <div className="space-y-4 text-sm">
        <p className="text-muted">{t('Each invoice or receipt gets its own link. Anyone with a link can view and download that document until the link expires.')}</p>
        {clients.size > 1 && (
          <p className="rounded-xl bg-warning-soft px-3.5 py-2.5 text-warning">{t`These belong to ${clients.size} clients. Send each client only their own links.`}</p>
        )}
        {text && <textarea readOnly aria-label={t('Links')} value={text} onFocus={(event) => event.target.select()}
          className="h-56 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-xs text-ink outline-none focus:border-brand-border/40" />}
        {(problem || tooMany) && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-danger">
            <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t(problem || 'Choose up to 30 invoices or receipts at a time.')}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2.5">
          <SecondaryButton disabled={busy} onClick={onClose}>{t('Close')}</SecondaryButton>
          {text && !problem
            ? <PrimaryButton onClick={copy}><Copy size={15} aria-hidden="true" />{t('Copy links')}</PrimaryButton>
            : <PrimaryButton disabled={busy || tooMany} onClick={create}>
              {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
              {t(busy ? 'Creating links…' : problem ? 'Try again' : 'Create links')}
            </PrimaryButton>}
        </div>
      </div>
    </Modal>
  );
}

// For the bar shown while rows are selected (SelectableList `tools`): their PDFs in one file, signed
// or not, and their share links. `onChange` runs after either window closes, for a list that shows signatures or links.
export default function DocumentTools({ documents, onChange }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState('');
  const close = () => { setOpen(''); onChange?.(); };
  return <>
    <button type="button" className={BUTTON} onClick={() => setOpen('pdf')}><FileText size={15} aria-hidden="true" />{t('Download or sign PDF')}</button>
    <button type="button" className={BUTTON} onClick={() => setOpen('links')}><Link2 size={15} aria-hidden="true" />{t('Share links')}</button>
    {open === 'pdf' && <PdfDialog documents={documents} onClose={close} />}
    {open === 'links' && <LinksDialog documents={documents} onClose={close} />}
  </>;
}
