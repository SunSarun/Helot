import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Landmark } from 'lucide-react';
import { Link } from 'react-router';
import { MainFilters } from '../../components/ui/FilterBar';
import { PageHeader, StatusBadge } from '../../components/ui/Primitives';
import { useCrm } from '../../context/CrmContext';
import { dateLabel, timestampKey, todayKey } from '../../lib/dates';
import { portalEventFilters } from '../../lib/listFilters';
import { portalEvents } from '../../lib/portalRecords';
import { useListFilters } from '../../lib/useListFilters';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { useLanguage } from '../../locales/language';

// One colour per event type, used for the chips, dots, legend and agenda.
// The classes are ones appearance.css already maps for dark mode.
const GOVERNMENT = 'Government tax deadline';
const EVENT_STYLES = {
  [GOVERNMENT]: { chip: 'bg-orange-soft text-orange', dot: 'bg-orange-solid' },
  'Service start': { chip: 'bg-teal-soft text-teal', dot: 'bg-teal-solid' },
  'Milestone due': { chip: 'bg-warning-soft text-warning', dot: 'bg-warning-solid' },
  'Milestone completed': { chip: 'bg-success-soft text-success', dot: 'bg-success-solid' },
  'Document deadline': { chip: 'bg-brand-soft text-brand-text', dot: 'bg-brand-bright' },
  Consultation: { chip: 'bg-info-soft text-info', dot: 'bg-info-solid' },
  'Contract end': { chip: 'bg-danger-soft text-danger', dot: 'bg-danger-solid' },
};
const FALLBACK_STYLE = EVENT_STYLES['Document deadline'];
const navButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-brand-text transition-colors hover:bg-brand-soft';
const CHIPS_PER_DAY = 3;

function monthGrid(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const start = new Date(first);
  start.setUTCDate(1 - first.getUTCDay());
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const weeks = Math.ceil((first.getUTCDay() + daysInMonth) / 7);
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    const key = date.toISOString().slice(0, 10);
    return { key, number: date.getUTCDate(), inMonth: key.startsWith(month) };
  });
}

export default function PortalCalendarPage() {
  const { t, language, formatDate } = useLanguage();
  const crm = useCrm();
  const today = todayKey();
  const taxCalendar = useWorkspaceData('/calendar/tax-deadlines');
  const [showGovernment, setShowGovernment] = useState(true);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState('');
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));

  const formats = useMemo(() => ({
    month: new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    weekdayShort: new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' }),
    weekdayNarrow: new Intl.DateTimeFormat(language, { weekday: 'narrow', timeZone: 'UTC' }),
    full: new Intl.DateTimeFormat(language, { dateStyle: 'full', timeZone: 'UTC' }),
    agenda: new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
    number: new Intl.NumberFormat(language),
  }), [language]);

  const government = showGovernment ? (taxCalendar.data?.deadlines ?? []).map((item) => ({
    id: `gdt-${item.id}`, day: item.dueDate, title: item.title, type: GOVERNMENT, everyone: true,
    detail: 'Cambodia General Department of Taxation', href: taxCalendar.data.sourceUrl,
  })) : [];
  const all = [...portalEvents(crm), ...government].sort((a, b) => a.day.localeCompare(b.day));
  const list = useListFilters(portalEventFilters(all, Object.keys(EVENT_STYLES)));
  const events = all.filter((event) => list.matches(event, []));
  const lastSync = timestampKey(taxCalendar.data?.syncedAt);
  const byDay = new Map();
  for (const event of events) byDay.set(event.day, [...(byDay.get(event.day) ?? []), event]);
  const monthEvents = events.filter(({ day }) => day.startsWith(month));
  const shown = selected ? byDay.get(selected) ?? [] : monthEvents;
  const agenda = [];
  for (const event of shown) {
    const group = agenda.at(-1);
    if (group?.day === event.day) group.events.push(event);
    else agenda.push({ day: event.day, events: [event] });
  }
  const types = [...new Set(monthEvents.map(({ type }) => type))];

  function shiftMonth(offset) {
    setMonth(new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7));
    setSelected('');
  }

  function pick(day) {
    if (!day.startsWith(month)) setMonth(day.slice(0, 7));
    setSelected(selected === day ? '' : day);
  }

  const date = (key) => new Date(`${key}T00:00:00Z`);

  return (
    <div className="space-y-6">
      <PageHeader title={t('Calendar')} subtitle={t('See your consultation dates, service milestones, and document deadlines.')} />

      <section aria-labelledby="calendar-month" className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="calendar-month" className="text-xl font-semibold text-ink sm:text-2xl" aria-live="polite">{formats.month.format(first)}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={showGovernment} onClick={() => setShowGovernment(!showGovernment)}
              className={`flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${showGovernment
                ? 'border-orange-line bg-orange-soft text-orange' : 'border-line text-muted hover:bg-brand-soft'}`}>
              <Landmark size={16} aria-hidden="true" />{t('Tax deadlines')}
            </button>
            <button type="button" className={navButton} aria-label={t('Previous month')} onClick={() => shiftMonth(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
            <button type="button" className="h-10 rounded-xl border border-line px-4 text-sm font-semibold text-brand-text transition-colors hover:bg-brand-soft"
              onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>{t('Today')}</button>
            <button type="button" className={navButton} aria-label={t('Next month')} onClick={() => shiftMonth(1)}><ChevronRight size={18} aria-hidden="true" /></button>
          </div>
        </div>

        {list.filters.length > 0 && <div className="mb-4 flex flex-wrap items-center gap-3"><MainFilters list={list} /></div>}

        <div className="overflow-hidden rounded-xl border border-line">
          <div className="grid grid-cols-7 border-b border-line bg-inset" aria-hidden="true">
            {Array.from({ length: 7 }, (_, index) => {
              const weekday = new Date(Date.UTC(2026, 0, 4 + index));
              return (
                <p key={index} className="py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-muted">
                  <span className="sm:hidden">{formats.weekdayNarrow.format(weekday)}</span>
                  <span className="hidden sm:inline">{formats.weekdayShort.format(weekday)}</span>
                </p>
              );
            })}
          </div>
          <div className="grid grid-cols-7">
            {monthGrid(month).map(({ key, number, inMonth }, index) => {
              const dayEvents = byDay.get(key) ?? [];
              const active = selected === key;
              const isToday = key === today;
              const label = formats.full.format(date(key));
              return (
                <button key={key} type="button" onClick={() => pick(key)} aria-pressed={active}
                  aria-current={isToday ? 'date' : undefined}
                  aria-label={dayEvents.length ? t`${label} (${dayEvents.length} events)` : label}
                  className={`group flex min-h-16 min-w-0 flex-col gap-1 border-line-soft p-1.5 text-left transition-colors sm:min-h-28 sm:p-2 lg:min-h-32
                    ${index % 7 ? 'border-l' : ''} ${index >= 7 ? 'border-t' : ''}
                    ${active ? 'bg-brand-soft' : inMonth ? 'bg-surface hover:bg-inset' : 'bg-inset hover:bg-tint'}`}>
                  <span className={`grid h-7 w-7 place-items-center rounded-full text-sm font-semibold
                    ${isToday ? 'bg-brand text-white' : active ? 'text-brand-text' : inMonth ? 'text-ink' : 'text-faint'}`}>
                    {formats.number.format(number)}
                  </span>
                  {dayEvents.length > 0 && (
                    <>
                      <span className="flex flex-wrap gap-1 px-1 sm:hidden" aria-hidden="true">
                        {dayEvents.slice(0, 3).map((event) => <span key={event.id} className={`h-1.5 w-1.5 rounded-full ${(EVENT_STYLES[event.type] || FALLBACK_STYLE).dot}`} />)}
                      </span>
                      <span className="hidden min-w-0 flex-col gap-1 sm:flex" aria-hidden="true">
                        {dayEvents.slice(0, CHIPS_PER_DAY).map((event) => (
                          <span key={event.id} className={`truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-4 ${(EVENT_STYLES[event.type] || FALLBACK_STYLE).chip} ${inMonth ? '' : 'opacity-60'}`}>
                            {t(event.title)}
                          </span>
                        ))}
                        {dayEvents.length > CHIPS_PER_DAY && (
                          <span className="px-1.5 text-[11px] font-semibold text-muted">{t`+${dayEvents.length - CHIPS_PER_DAY} more`}</span>
                        )}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {types.length > 0 ? (
            <ul className="flex flex-wrap gap-x-5 gap-y-2" aria-label={t('Event types')}>
              {types.map((type) => (
                <li key={type} className="flex items-center gap-2 text-xs font-medium text-muted">
                  <span className={`h-2.5 w-2.5 rounded-full ${(EVENT_STYLES[type] || FALLBACK_STYLE).dot}`} aria-hidden="true" />{t(type)}
                </li>
              ))}
            </ul>
          ) : <span />}
          {showGovernment && lastSync && (
            <p className="text-xs text-muted">
              {t('GDT last checked')} <time dateTime={lastSync}>{formatDate(lastSync, true, dateLabel(lastSync))}</time>
            </p>
          )}
        </div>
        {showGovernment && (taxCalendar.error || (taxCalendar.data && !taxCalendar.data.syncedAt)) && (
          <p className="mt-3 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-strong" role="status">
            {t(taxCalendar.error ? 'The government tax calendar could not be loaded.' : 'Government tax deadlines have not been imported yet.')}
            {taxCalendar.error && <> <button type="button" onClick={taxCalendar.reload} className="font-semibold underline">{t('Retry')}</button></>}
          </p>
        )}
      </section>

      <section aria-labelledby="calendar-agenda" className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="calendar-agenda" className="text-lg font-semibold text-ink" aria-live="polite">
            {selected ? formats.agenda.format(date(selected)) : t('Dates this month')}
          </h2>
          {selected && <button type="button" className="auth-link text-sm" onClick={() => setSelected('')}>{t('Show entire month')}</button>}
        </div>
        {!agenda.length && (
          <p className="rounded-xl bg-brand-softer px-4 py-4 text-sm text-muted">
            {list.active ? t('No events match your filters.') : selected ? t('No events on this date.') : t('No events this month.')}
          </p>
        )}
        <div className="space-y-5">
          {agenda.map(({ day, events: dayEvents }) => (
            <div key={day}>
              {!selected && (
                <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                  <time dateTime={day}>{formats.agenda.format(date(day))}</time>
                  {day === today && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] text-white normal-case tracking-normal">{t('Today')}</span>}
                </h3>
              )}
              <ul className="space-y-2">
                {dayEvents.map((event) => {
                  const { id, to, href, title, type, detail, status } = event;
                  const rowClass = 'flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-line-soft px-3 py-3 transition-colors hover:border-line hover:bg-inset sm:px-4';
                  const content = (
                    <>
                      <span className={`h-9 w-1.5 shrink-0 rounded-full ${(EVENT_STYLES[type] || FALLBACK_STYLE).dot}`} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold text-ink">{t(title)}</span>
                        <span className="block text-xs text-muted">{t(type)}{detail && ` · ${t(detail)}`}</span>
                      </span>
                      {status && <StatusBadge label={status} className="hidden sm:inline-flex" />}
                      {href
                        ? <ExternalLink size={16} aria-hidden="true" className="shrink-0 text-faint" />
                        : <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />}
                    </>
                  );
                  return (
                    <li key={id} className="flex items-center gap-3">
                      {href
                        ? <a href={href} target="_blank" rel="noreferrer" className={rowClass}>{content}</a>
                        : <Link to={to} className={rowClass}>{content}</Link>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
