import { dateKey, dateLabel } from '../../lib/dates';
import { daysPastDue } from '../../lib/receivables';
import { useLanguage } from '../../locales/language';

export default function InvoiceDue({ invoice }) {
  const { t, formatDate } = useLanguage();
  const days = invoice ? daysPastDue(invoice) : null;
  if (days === null) return <span className="text-[#8E869C]">—</span>;

  const showCount = invoice.balance > 0 && invoice.status !== 'Draft';
  const count = days > 0
    ? (days === 1 ? t('1 day overdue') : t`${days} days overdue`)
    : days === 0 ? t('Due today') : (days === -1 ? t('Due in 1 day') : t`Due in ${-days} days`);
  const tone = days > 0 ? 'text-[#A42843]' : days === 0 ? 'text-[#9A6314]' : 'text-[#766E84]';

  return (
    <span className="inline-flex flex-col gap-0.5">
      <time dateTime={dateKey(invoice.dueFullDate)} className="font-medium text-[#2D2638]">
        {formatDate(invoice.dueFullDate, true, dateLabel(invoice.dueFullDate))}
      </time>
      {showCount && <span className={`text-[11px] font-semibold ${tone}`}>{count}</span>}
    </span>
  );
}
