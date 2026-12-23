import { useState } from 'react';
import { Download, PenLine } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { savedDocument } from '../../lib/billingDocuments';
import { downloadFile } from '../../lib/crmFiles';
import { dateLabel, timestampKey } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import DeleteAction from '../ui/DeleteAction';
import PdfDialog from '../billing/PdfDialog';
import { LinkButtons, LinkChip } from './FileLink';

const CHIP = 'inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold';

// An invoice or receipt in Files (crm/billing_files.py): what it says now. `client` names its
// client too, in the list that covers every client.
export function BillingFileMeta({ billing, client }) {
  const { t } = useLanguage();
  const { kind, amount, balance, isOverdue, clientName } = billing;
  return <>
    {t(kind === 'invoice' ? 'Invoice' : 'Receipt')}
    {client && ` · ${clientName}`}
    {' · '}<span className="font-semibold text-body">{kind === 'receipt' ? formatMoney(amount) : balance > 0 ? t`${formatMoney(balance)} to pay` : t('Paid in full')}</span>
    {isOverdue && <> · <span className="font-semibold text-danger">{t('Overdue')}</span></>}
  </>;
}

export function BillingFileChips({ billing: { signature, link } }) {
  const { t, formatDate } = useLanguage();
  const day = (value) => {
    const key = timestampKey(value);
    return formatDate(key, true, dateLabel(key));
  };
  if (!signature && !link) return null;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-1">
      {signature && (
        <span className={`${CHIP} bg-brand-soft text-brand-text`}>
          <PenLine size={11} aria-hidden="true" className="shrink-0" /><span className="truncate">{t`Signed by ${signature.name}`} · {day(signature.at)}</span>
        </span>
      )}
      {signature?.changed && <span className={`${CHIP} bg-warning-soft text-warning`}>{t('Updated after signing')}</span>}
      <LinkChip link={link} />
    </p>
  );
}

// `button` is the list's icon button style. `onChange` runs after signing or sharing; `onRemove` takes it out of Files.
export function BillingFileActions({ item, button, onChange, onRemove }) {
  const { t } = useLanguage();
  const [signing, setSigning] = useState(false);
  const { kind, number, link, signature } = item.billing;
  const document = savedDocument(item);

  return <>
    <LinkButtons kind={kind} link={link} name={number} basePath={document.basePath} button={button} onChange={onChange} />
    <button type="button" className={button} onClick={() => setSigning(true)} aria-label={t`Sign PDF of ${number}`} title={t(signature ? 'Sign again' : 'Sign PDF')}>
      <PenLine size={15} aria-hidden="true" />
    </button>
    <button type="button" className={button} onClick={() => downloadFile(item.download)} aria-label={t`Download ${item.name}`} title={t('Download')}>
      <Download size={15} aria-hidden="true" />
    </button>
    <DeleteAction compact name={item.name} onDelete={onRemove}
      message={t(kind === 'invoice' ? 'This removes it from Files, with its signature, and its share link stops working. The invoice stays in Billing.'
        : 'This removes it from Files, with its signature, and its share link stops working. The payment stays in Billing.')} />
    {signing && <PdfDialog documents={[document]} sign onClose={() => { setSigning(false); onChange(); }} />}
  </>;
}
