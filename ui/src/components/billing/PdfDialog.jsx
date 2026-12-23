import { useState } from 'react';
import { Link } from 'react-router';
import { CircleAlert, CircleCheck, Download, FolderOpen, Link2, LoaderCircle, PenLine } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { MAX_DOCUMENTS } from '../../lib/billingDocuments';
import { todayKey } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { NEW_SIGNATURE, signatureReady, signatureRequest } from '../../lib/signature';
import { requestFile } from '../../lib/workspaceApi';
import { Modal, PrimaryButton, SecondaryButton } from '../ui/Primitives';
import ShareLinkDialog from './ShareLinkDialog';
import SignatureField from './SignatureField';

// Invoices and receipts (lib/billingDocuments.js) as one PDF, signed or not. Each is then listed in Files, where
// it stays current; the window ends with the way there and, for one document, its share link.
export default function PdfDialog({ documents, sign = false, onClose }) {
  const { t } = useLanguage();
  const { closeModal } = useCrm();
  const [chosen] = useState(documents);
  const [signature, setSignature] = useState(sign ? NEW_SIGNATURE : null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');
  const [sharing, setSharing] = useState(false);
  const single = chosen.length === 1;
  const tooMany = chosen.length > MAX_DOCUMENTS;

  async function download() {
    setBusy(true);
    setProblem('');
    try {
      const { downloadBlob } = await import('../../lib/spreadsheet');
      const file = await requestFile('/invoices/documents/pdf', {
        documents: chosen.map(({ invoiceId, paymentId }) => ({ invoiceId, paymentId })), ...signatureRequest(signature),
      });
      const name = `${single ? chosen[0].number : `helot-billing-${todayKey()}`}${signature ? '-signed' : ''}.pdf`;
      downloadBlob(file, name);
      setSaved(name);
    } catch (error) {
      setProblem(error.status ? error.message : 'The file could not be created. Try again.');
    }
    setBusy(false);
  }

  if (sharing) return <ShareLinkDialog kind={chosen[0].kind} basePath={chosen[0].basePath} number={chosen[0].number} onClose={onClose} />;
  if (saved) {
    const clients = new Set(chosen.map((item) => item.clientId));
    return (
      <Modal open onClose={onClose} title={t(signature ? 'PDF signed' : 'PDF downloaded')} subtitle={single ? chosen[0].number : t`${chosen.length} documents in one PDF`}>
        <div className="space-y-4 text-sm">
          <div role="status" className="flex items-start gap-2.5 rounded-xl bg-success-soft px-3.5 py-3 text-success">
            <CircleCheck size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">{t`Downloaded ${saved}.`}</p>
          </div>
          <p className="text-muted">{t(single
            ? 'It is also in Files. The PDF there and its share link always show the latest payments and balance.'
            : 'Each document is also in Files. The PDFs there and their share links always show the latest payments and balance.')}</p>
          <div className="flex flex-wrap justify-end gap-2.5">
            <SecondaryButton onClick={onClose}>{t('Close')}</SecondaryButton>
            <Link to={`/files?place=billing${clients.size === 1 ? `:${encodeURIComponent(chosen[0].clientId)}` : ''}`} onClick={() => { onClose(); closeModal(); }}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas">
              <FolderOpen size={16} aria-hidden="true" />{t('Open in Files')}
            </Link>
            {single && <PrimaryButton onClick={() => setSharing(true)}><Link2 size={16} aria-hidden="true" />{t('Share link')}</PrimaryButton>}
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} title={t(signature ? 'Sign PDF' : 'Download PDF')}
      subtitle={single ? chosen[0].number : t`${chosen.length} documents in one PDF`}>
      <div className="space-y-4 text-sm">
        {!single && (
          <ul aria-label={t('Documents')} className="max-h-44 divide-y divide-line-soft overflow-y-auto rounded-xl border border-line">
            {chosen.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-3 px-3.5 py-2">
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">{item.number}</span>
                  <span className="block truncate text-xs text-muted">{t(item.kind === 'invoice' ? 'Invoice' : 'Receipt')} · {item.clientName}</span>
                </span>
                <span className="shrink-0 tabular-nums text-ink">{formatMoney(item.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        <SignatureField signature={signature} onChange={setSignature} disabled={busy} />
        {signature && <p className="text-xs text-muted">{t('The signed copy is kept in Files, and its share link opens it.')}</p>}
        {(problem || tooMany) && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-danger">
            <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t(problem || 'Choose up to 30 invoices or receipts at a time.')}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2.5">
          <SecondaryButton disabled={busy} onClick={onClose}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton disabled={busy || tooMany || !signatureReady(signature)} onClick={download}>
            {busy ? <><LoaderCircle size={16} className="animate-spin" aria-hidden="true" />{t('Preparing the file…')}</>
              : signature ? <><PenLine size={16} aria-hidden="true" />{t('Sign and download')}</>
                : <><Download size={16} aria-hidden="true" />{t('Download PDF')}</>}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
}
