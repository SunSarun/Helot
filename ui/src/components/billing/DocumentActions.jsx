import { useState } from 'react';
import { Download, Link2, PenLine } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { downloadFile } from '../../lib/crmFiles';
import { SecondaryButton } from '../ui/Primitives';
import PdfDialog from './PdfDialog';
import ShareLinkDialog from './ShareLinkDialog';

// `iconOnly` is for table rows, where the words would not fit.
function Action({ icon: Icon, text, label, onClick, compact, iconOnly, disabled }) {
  return iconOnly ? (
    <button type="button" aria-label={label} title={text} disabled={disabled} onClick={onClick}
      className="rounded-lg p-1.5 align-middle text-muted hover:bg-brand-softer hover:text-brand-text cursor-pointer">
      <Icon size={16} aria-hidden="true" />
    </button>
  ) : (
    <SecondaryButton className={compact ? 'px-3! py-1.5! text-xs!' : ''} aria-label={label} disabled={disabled} onClick={onClick}>
      <Icon size={compact ? 14 : 15} aria-hidden="true" />{text}
    </SecondaryButton>
  );
}

// Opens the share window of an invoice or receipt. `basePath` is its API path: /portal/invoices/… for the
// company, /invoices/… for staff.
export function ShareLinkButton({ kind = 'receipt', basePath, number, compact = false, iconOnly = false }) {
  const { t } = useLanguage();
  const [sharing, setSharing] = useState(false);
  return <>
    <Action icon={Link2} text={t('Share link')} label={t`Share link to ${number}`} compact={compact} iconOnly={iconOnly} onClick={() => setSharing(true)} />
    {sharing && <ShareLinkDialog kind={kind} basePath={basePath} number={number} onClose={() => setSharing(false)} />}
  </>;
}

// An invoice's or receipt's actions: download it as a PDF, sign that PDF, or share a link to it. Only
// staff sign: they pass the document itself (lib/billingDocuments.js) as `sign`.
export default function DocumentActions({ kind = 'receipt', basePath, number, sign, compact = false, iconOnly = false, disabled = false }) {
  const { t } = useLanguage();
  const [signing, setSigning] = useState(false);
  const look = { compact, iconOnly, disabled };
  return <>
    <Action icon={Download} text={t(kind === 'invoice' ? 'Download invoice PDF' : 'Download PDF')} label={t`Download PDF of ${number}`} {...look} onClick={() => downloadFile(basePath)} />
    {sign && <Action icon={PenLine} text={t('Sign PDF')} label={t`Sign PDF of ${number}`} {...look} onClick={() => setSigning(true)} />}
    <ShareLinkButton kind={kind} basePath={basePath} number={number} compact={compact} iconOnly={iconOnly} />
    {signing && <PdfDialog documents={[sign]} sign onClose={() => setSigning(false)} />}
  </>;
}

// The same actions for staff, from the document itself.
export function StaffDocumentActions({ document, ...look }) {
  return <DocumentActions kind={document.kind} basePath={document.basePath} number={document.number} sign={document} {...look} />;
}
