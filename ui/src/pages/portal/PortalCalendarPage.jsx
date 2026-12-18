import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader, SecondaryButton } from '../../components/ui/Primitives';
import { useCrm } from '../../context/CrmContext';
import { todayKey } from '../../lib/dates';
import { portalEvents } from '../../lib/portalRecords';
import { useLanguage } from '../../locales/language';
import { PortalDate, PortalEventList, PortalPanel } from './PortalRecords';

const buttonStyle = 'grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#E7E0ED] text-plum-900 hover:bg-[#F8F5FB] disabled:opacity-50';

export default function PortalCalendarPage() {
  const { t, language } = useLanguage();
  const crm = useCrm();
  const today = todayKey();
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState('');
  const [year, monthNumber] = month.split('-').map(Number);
  const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1));
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const start = firstDay.getUTCDay();
  const monthTitle = new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(firstDay);
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' });
  const fullDate = new Intl.DateTimeFormat(language, { dateStyle: 'full', timeZone: 'UTC' });
  const dayNumber = new Intl.NumberFormat(language);
  const monthEvents = portalEvents(crm).filter(({ day }) => day.startsWith(month));
  const shown = selected ? monthEvents.filter(({ day }) => day === selected) : monthEvents;

  function shiftMonth(offset) {
    const next = new Date(Date.UTC(year, monthNumber - 1 + offset, 1));
    setMonth(next.toISOString().slice(0, 7));
    setSelected('');
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('Calendar')} subtitle={t('See your consultation dates, service milestones, and document deadlines.')} />
      <div className="grid items-start gap-5 xl:grid-cols-[1.25fr_1fr]">
        <PortalPanel title={monthTitle} action={(
          <div className="flex items-center gap-1.5">
            <button type="button" className={buttonStyle} aria-label={t('Previous month')} onClick={() => shiftMonth(-1)}><ChevronLeft size={17} /></button>
            <SecondaryButton className="h-9 px-3! py-1!" onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>{t('Today')}</SecondaryButton>
            <button type="button" className={buttonStyle} aria-label={t('Next month')} onClick={() => shiftMonth(1)}><ChevronRight size={17} /></button>
          </div>
        )}>
          <div className="grid grid-cols-7 gap-1 rounded-xl bg-[#F8F5FB] p-2 sm:gap-2 sm:p-3">
            {Array.from({ length: 7 }, (_, index) => (
              <p key={`weekday-${index}`} className="mb-1 text-center text-[10px] font-semibold text-[#665D74] sm:text-xs" aria-hidden="true">
                {weekday.format(new Date(Date.UTC(2026, 0, 4 + index)))}
              </p>
            ))}
            {Array.from({ length: start }, (_, index) => <span key={`blank-${index}`} />)}
            {Array.from({ length: days }, (_, index) => {
              const number = index + 1;
              const date = `${month}-${String(number).padStart(2, '0')}`;
              const count = monthEvents.filter(({ day }) => day === date).length;
              const active = selected === date;
              const dateText = fullDate.format(new Date(`${date}T00:00:00Z`));

              return (
                <button key={date} type="button" aria-current={date === today ? 'date' : undefined} aria-pressed={active} aria-label={count ? t`${dateText} (${count} events)` : dateText} onClick={() => setSelected(active ? '' : date)} className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1 text-xs font-semibold sm:min-h-14 sm:text-sm ${active ? 'border-plum-900 bg-plum-900 text-white' : 'border-[#E7E0ED] bg-white text-[#372A43] hover:border-[#9869B3]'} ${date === today && !active ? 'border-[#9869B3] text-plum-900' : ''}`}>
                  <span>{dayNumber.format(number)}</span>
                  <span className={`h-3 text-[9px] leading-3 ${active ? 'text-white' : 'text-[#5E257E]'}`} aria-hidden="true">{count ? dayNumber.format(count) : ''}</span>
                </button>
              );
            })}
          </div>
        </PortalPanel>
        <PortalPanel title={selected ? <PortalDate value={selected} /> : t('This month')} action={selected && <button type="button" className="auth-link text-sm" onClick={() => setSelected('')}>{t('Show entire month')}</button>}>
          <PortalEventList events={shown} empty={selected ? t('No events on this date.') : t('No events this month.')} />
        </PortalPanel>
      </div>
    </div>
  );
}
