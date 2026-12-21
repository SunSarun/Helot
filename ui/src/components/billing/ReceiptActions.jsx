import { useState } from 'react';
import { Download, Link2 } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { downloadFile } from '../../lib/crmFiles';
import { SecondaryButton } from '../ui/Primitives';
import ReceiptShareDialog from './ReceiptShareDialog';

// A receipt's two actions: download it as a PDF, or share a link to it.
// `basePath` is the receipt's API path: /portal/invoices/… for the company, /invoices/… for staff.
export default function ReceiptActions({ basePath, receiptNumber, compact = false }) {
  const { t } = useLanguage();
  const [sharing, setSharing] = useState(false);
  const size = compact ? 'px-3! py-1.5! text-xs!' : '';
  const icon = compact ? 14 : 15;
  return <>
    <SecondaryButton className={size} aria-label={t`Download PDF of ${receiptNumber}`} onClick={() => downloadFile(basePath)}>
      <Download size={icon} aria-hidden="true" />{t('Download PDF')}
    </SecondaryButton>
    <SecondaryButton className={size} aria-label={t`Share link to ${receiptNumber}`} onClick={() => setSharing(true)}>
      <Link2 size={icon} aria-hidden="true" />{t('Share link')}
    </SecondaryButton>
    {sharing && <ReceiptShareDialog basePath={basePath} receiptNumber={receiptNumber} onClose={() => setSharing(false)} />}
  </>;
}
