import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Landmark } from 'lucide-react';
import { Link } from 'react-router';
import { MainFilters } from '../components/ui/FilterBar';
import { PageHeader, StatusBadge } from '../components/ui/Primitives';
import { useCrm } from '../context/CrmContext';
import { dateKey, dateLabel, timestampKey, todayKey } from '../lib/dates';
import { eventFilters } from '../lib/listFilters';
import { useListFilters } from '../lib/useListFilters';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { useLanguage } from '../locales/language';

const GOVERNMENT = 'Government tax deadline';
const EVENT_STYLES = {
  [GOVERNMENT]: { chip: 'bg-orange-soft text-orange', dot: 'bg-orange-solid' },
  Task: { chip: 'bg-brand-soft text-brand-text', dot: 'bg-brand-bright' },
  'Service stage': { chip: 'bg-teal-soft text-teal', dot: 'bg-teal-solid' },
  'Contract end': { chip: 'bg-danger-soft text-danger', dot: 'bg-danger-solid' },
  Document: { chip: 'bg-warning-soft text-warning', dot: 'bg-warning-solid' },
  'Follow-up': { chip: 'bg-danger-soft text-danger', dot: 'bg-danger-solid' },
  Invoice: { chip: 'bg-info-soft text-info', dot: 'bg-info-solid' },
  Consultation: { chip: 'bg-success-soft text-success', dot: 'bg-success-solid' },
};
const FALLBACK_STYLE = EVENT_STYLES.Document;
const navButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-canvas cursor-pointer';
// The month's list starts with this many events; "Show all" opens the rest.
const AGENDA_LIMIT = 12;
// Each event type comes from records a role may not load; offer only the types it can see.
const TYPE_ACCESS = {
  Task: 'tasksManage', 'Service stage': 'servicesManage', 'Contract end': 'servicesManage', Document: 'confidentialDocs',
  'Follow-up': 'communicationsManage', Invoice: 'billingManage', Consultation: 'reservationsManage',
};
const recordLink = (path, id) => `${path}?record=${encodeURIComponent(id)}`;
const utcDate = (year, month, day = 1) => new Date(Date.UTC(year, month, day));

function monthGrid(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  const first = utcDate(year, monthNumber - 1);
  const start = utcDate(year, monthNumber - 1, 1 - first.getUTCDay());
  const daysInMonth = utcDate(year, monthNumber, 0).getUTCDate();
  const weeks = Math.ceil((first.getUTCDay() + daysInMonth) / 7);
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const day = utcDate(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + index);
    const key = day.toISOString().slice(0, 10);
    return { key, number: day.getUTCDate(), inMonth: key.startsWith(month) };
  });
}

export default function CalendarPage() {
  const { language, t, formatDate } = useLanguage();
  const { activeRole, clients, engagements, documents, tasks, communications, invoices } = useCrm();
  const permissions = activeRole.permissions;
  const { data, error, reload } = useWorkspaceData(permissions.reservationsManage ? '/reservations' : null);
  const taxCalendar = useWorkspaceData('/calendar/tax-deadlines');
  const today = todayKey();
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [showCompleted, setShowCompleted] = useState(true);
  const [showGovernment, setShowGovernment] = useState(true);
  const [year, monthNumber] = month.split('-').map(Number);
  const first = utcDate(year, monthNumber - 1);

  const visibleTypes = Object.keys(EVENT_STYLES).filter((type) => !TYPE_ACCESS[type] || permissions[TYPE_ACCESS[type]]);

  const formats = useMemo(() => ({
    month: new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    weekdayShort: new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' }),
    weekdayNarrow: new Intl.DateTimeFormat(language, { weekday: 'narrow', timeZone: 'UTC' }),
    full: new Intl.DateTimeFormat(language, { dateStyle: 'full', timeZone: 'UTC' }),
    agenda: new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
    number: new Intl.NumberFormat(language),
  }), [language]);

  const cells = monthGrid(month);
  const gridStart = cells[0].key;
  const gridEnd = cells.at(-1).key;
  const reservations = data?.reservations ?? [];
  // A booking keeps the company name typed then; its client may have been renamed since.
  const companyNames = new Map(clients.map((item) => [item.id, item.companyName]));
  const government = showGovernment ? (taxCalendar.data?.deadlines ?? []).filter((item) => item.dueDate >= gridStart && item.dueDate <= gridEnd).map((item) => ({
    id: `gdt-${item.id}`, type: GOVERNMENT, everyone: true, date: item.dueDate, title: item.title,
    sourceUrl: taxCalendar.data.sourceUrl, detail: t('Cambodia General Department of Taxation'),
  })) : [];
  const events = [
    ...government,
    ...tasks.map((item) => ({
      id: `task-${item.id}`, type: 'Task', clientId: item.clientId, clientName: item.clientName, people: [item.assignee], date: item.dueFullDate, title: item.title,
      detail: item.clientName || item.assignee, to: recordLink('/tasks', item.id), status: item.status,
      completed: item.status === 'Completed',
    })),
    ...engagements.flatMap((item) => [
      {
        id: `contract-${item.id}`, type: 'Contract end', clientId: item.clientId, clientName: item.clientName, people: item.owners, date: item.contractEnd, title: item.serviceName,
        detail: item.clientName, to: recordLink('/services', item.id), status: item.status,
        completed: item.status === 'Completed',
      },
      ...(item.progress?.stages ?? []).map((stage) => ({
        id: `stage-${item.id}-${stage.id}`, type: 'Service stage', clientId: item.clientId, clientName: item.clientName, people: item.owners, date: stage.dueDate, title: stage.label,
        detail: `${item.clientName} · ${item.serviceName}`, to: `/services?progress=${encodeURIComponent(item.id)}`,
        status: stage.status, completed: stage.status === 'Completed',
      })),
    ]),
    ...documents.map((item) => ({
      id: `document-${item.id}`, type: 'Document', clientId: item.clientId, clientName: item.clientName, date: item.dueDate, title: item.documentName,
      detail: item.clientName, to: recordLink('/documents', item.id), status: item.status,
      completed: item.status === 'Received',
    })),
    ...communications.map((item) => ({
      id: `follow-up-${item.id}`, type: 'Follow-up', clientId: item.clientId, clientName: item.clientName, people: [item.employee], date: item.followUpFullDate,
      title: item.calendarTask || item.summary, detail: item.clientName,
      to: recordLink('/communications', item.id), status: item.status,
      completed: item.statusType === 'completed',
    })),
    ...invoices.map((item) => ({
      id: `invoice-${item.id}`, type: 'Invoice', clientId: item.clientId, clientName: item.clientName, date: item.dueFullDate, title: item.id,
      detail: item.clientName, to: recordLink('/billing', item.id), status: item.status,
      completed: item.balance <= 0,
    })),
    ...reservations.filter((item) => ['Scheduled', 'Converted'].includes(item.status)).map((item) => ({
      id: `reservation-${item.id}`, type: 'Consultation', clientId: item.clientId, clientName: companyNames.get(item.clientId) || item.companyName, date: item.appointmentDate,
      title: item.companyName, detail: item.fullName, to: recordLink('/reservations', item.id),
      status: item.status, completed: item.status === 'Converted',
    })),
  ].map((event) => ({ ...event, day: dateKey(event.date) })).filter((event) => event.day);

  const list = useListFilters(eventFilters(events, visibleTypes));
  // Date order keeps each day in one agenda group.
  const visibleEvents = events.filter((event) => list.matches(event, []) && (showCompleted || !event.completed))
    .sort((a, b) => a.day.localeCompare(b.day));
  const byDay = new Map();
  for (const event of visibleEvents) {
    if (event.day < gridStart || event.day > gridEnd) continue;
    byDay.set(event.day, [...(byDay.get(event.day) ?? []), event]);
  }
  const monthEvents = visibleEvents.filter((event) => event.day.startsWith(month));
  const agendaEvents = selected ? (byDay.get(selected) ?? []) : monthEvents;
  const agenda = [];
  for (const event of agendaEvents) {
    const group = agenda.at(-1);
    if (group?.day === event.day) group.events.push(event);
    else agenda.push({ day: event.day, events: [event] });
  }
  const agendaTotal = agendaEvents.length;
  const shownAgenda = [];
  let room = showAll || selected ? Infinity : AGENDA_LIMIT;
  for (const group of agenda) {
    if (room <= 0) break;
    shownAgenda.push({ ...group, events: group.events.slice(0, room) });
    room -= group.events.length;
  }
  const eventTypes = [...new Set(monthEvents.map((event) => event.type))];
  const lastSync = timestampKey(taxCalendar.data?.syncedAt);

  function shiftMonth(offset) {
    setMonth(utcDate(year, monthNumber - 1 + offset).toISOString().slice(0, 7));
    setSelected('');
    setShowAll(false);
  }

  function pick(day) {
    if (!day.startsWith(month)) setMonth(day.slice(0, 7));
    setSelected(selected === day ? '' : day);
  }

  function goToToday() {
    setMonth(today.slice(0, 7));
    setSelected(today);
  }

  const date = (key) => new Date(`${key}T00:00:00Z`);

  return (
    <div className="space-y-6">
      <PageHeader title={t('Calendar')} subtitle={t(permissions.tasksManage
        ? 'Deadlines, service steps, follow-ups and meetings in one place.'
        : 'Invoice due dates and government tax deadlines.')} />

      {(error || taxCalendar.error || (!taxCalendar.loading && !lastSync)) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-strong" role="status">
          <span>{error
            ? t('Consultations could not be loaded.')
            : t(taxCalendar.error ? 'The government tax calendar could not be loaded.' : 'Government tax deadlines have not been imported yet.')}</span>
          {error && <button type="button" onClick={reload} className="font-semibold underline">{t('Retry')}</button>}
          {taxCalendar.error && <button type="button" onClick={taxCalendar.reload} className="font-semibold underline">{t('Retry')}</button>}
        </div>
      )}

      {/* Wide screens keep the list of dates beside the month instead of below it. */}
      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="calendar-month" className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="calendar-month" className="text-xl font-semibold text-ink sm:text-2xl" aria-live="polite">{formats.month.format(first)}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={showGovernment} onClick={() => setShowGovernment(!showGovernment)}
              className={`flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors cursor-pointer ${showGovernment
                ? 'border-orange-line bg-orange-soft text-orange' : 'border-line bg-surface text-muted hover:bg-canvas'}`}>
              <Landmark size={16} aria-hidden="true" />{t('Tax deadlines')}
            </button>
            <button type="button" className={navButton} aria-label={t('Previous month')} onClick={() => shiftMonth(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
            <button type="button" className="h-10 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-canvas cursor-pointer"
              onClick={goToToday}>{t('Today')}</button>
            <button type="button" className={navButton} aria-label={t('Next month')} onClick={() => shiftMonth(1)}><ChevronRight size={18} aria-hidden="true" /></button>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <MainFilters list={list} />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
            <input type="checkbox" checked={showCompleted} onChange={(event) => setShowCompleted(event.target.checked)} className="accent-brand" />
            {t('Show completed')}
          </label>
        </div>

        <div className="overflow-hidden rounded-xl border border-line">
          <div className="grid grid-cols-7 border-b border-line bg-inset" aria-hidden="true">
            {Array.from({ length: 7 }, (_, index) => {
              const weekday = utcDate(2026, 0, 4 + index);
              return (
                <p key={index} className="py-2.5 text-center text-xs font-medium text-muted">
                  <span className="sm:hidden">{formats.weekdayNarrow.format(weekday)}</span>
                  <span className="hidden sm:inline">{formats.weekdayShort.format(weekday)}</span>
                </p>
              );
            })}
          </div>
          <div className="grid grid-cols-7">
            {cells.map(({ key, number, inMonth }, index) => {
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
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold
                    ${isToday ? 'bg-brand text-white' : active ? 'text-brand-text' : inMonth ? 'text-ink' : 'text-faint'}`}>
                    {formats.number.format(number)}
                  </span>
                  {dayEvents.length > 0 && <>
                    <span className="flex flex-wrap gap-1 px-1 sm:hidden" aria-hidden="true">
                      {dayEvents.slice(0, 3).map((event) => <span key={event.id} className={`h-1.5 w-1.5 rounded-full ${(EVENT_STYLES[event.type] || FALLBACK_STYLE).dot}`} />)}
                    </span>
                    <span className="hidden min-w-0 flex-col gap-1 sm:flex" aria-hidden="true">
                      {dayEvents.slice(0, 3).map((event) => (
                        <span key={event.id} className={`truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-4 ${(EVENT_STYLES[event.type] || FALLBACK_STYLE).chip} ${inMonth ? '' : 'opacity-60'}`}>
                          {t(event.title)}
                        </span>
                      ))}
                      {dayEvents.length > 3 && <span className="px-1.5 text-[11px] font-semibold text-muted">{t`+${dayEvents.length - 3} more`}</span>}
                    </span>
                  </>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {eventTypes.length > 0 ? (
            <ul className="flex flex-wrap gap-x-5 gap-y-2" aria-label={t('Event types')}>
              {eventTypes.map((type) => (
                <li key={type} className="flex items-center gap-2 text-xs font-medium text-muted">
                  <span className={`h-2.5 w-2.5 rounded-full ${(EVENT_STYLES[type] || FALLBACK_STYLE).dot}`} aria-hidden="true" />{t(type)}
                </li>
              ))}
            </ul>
          ) : <span />}
          {showGovernment && lastSync && <p className="text-xs text-muted">{t('GDT last checked')} <time dateTime={lastSync}>{formatDate(lastSync, true, dateLabel(lastSync))}</time></p>}
        </div>
      </section>

      <section aria-labelledby="calendar-agenda"
        className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5 2xl:sticky 2xl:top-[88px] 2xl:max-h-[calc(100dvh-112px)] 2xl:overflow-y-auto">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="calendar-agenda" className="text-base font-semibold text-ink" aria-live="polite">
            {selected ? formats.agenda.format(date(selected)) : t('Dates this month')}
          </h2>
          {selected && <button type="button" className="text-sm font-semibold text-brand-text hover:underline cursor-pointer" onClick={() => setSelected('')}>{t('Show entire month')}</button>}
        </div>
        {!agenda.length && (
          <p className="rounded-xl bg-inset px-4 py-4 text-sm text-muted">
            {selected ? t('No events on this date.') : t('No events this month.')}
          </p>
        )}
        <div className="space-y-4">
          {shownAgenda.map(({ day, events: dayEvents }) => (
            <div key={day}>
              {!selected && <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
                <time dateTime={day}>{formats.agenda.format(date(day))}</time>
                {day === today && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] text-white">{t('Today')}</span>}
              </h3>}
              <ul className="space-y-0.5">
                {dayEvents.map((event) => {
                  const { id, to, sourceUrl, title, type, detail, status } = event;
                  const rowClass = '-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-inset';
                  const content = <>
                    <span className={`h-8 w-1 shrink-0 rounded-full ${(EVENT_STYLES[type] || FALLBACK_STYLE).dot}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-ink">{t(title)}</span>
                      <span className="block text-xs text-muted">{t(type)}{detail && ` · ${t(detail)}`}</span>
                    </span>
                    {status && <StatusBadge label={status} className="hidden sm:inline-flex 2xl:hidden" />}
                    {sourceUrl ? <ExternalLink size={16} aria-hidden="true" className="shrink-0 text-faint" /> : <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />}
                  </>;
                  return <li key={id} className="flex items-center gap-3">{sourceUrl
                    ? <a href={sourceUrl} target="_blank" rel="noreferrer" className={rowClass}>{content}</a>
                    : <Link to={to} className={rowClass}>{content}</Link>}
                  </li>;
                })}
              </ul>
            </div>
          ))}
        </div>
        {agendaTotal > AGENDA_LIMIT && !selected && (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}
            className="mt-3 text-sm font-semibold text-brand-text hover:underline cursor-pointer">
            {showAll ? t('Show fewer') : t`Show all ${agendaTotal}`}
          </button>
        )}
      </section>
      </div>
    </div>
  );
}
