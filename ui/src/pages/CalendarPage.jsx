import { useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { dateKey, dateLabel, todayKey } from '../lib/dates';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { useLanguage } from '../locales/language';
import { FilterSelect, PageHeader, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const eventTypes = [
  ['Task', 'bg-[#401457]'],
  ['Service stage', 'bg-[#0F6B66]'],
  ['Contract end', 'bg-[#6256A2]'],
  ['Document', 'bg-[#9A6314]'],
  ['Follow-up', 'bg-[#A42843]'],
  ['Invoice', 'bg-[#006B88]'],
  ['Reservation', 'bg-[#627D21]'],
];
const types = new Map(eventTypes);
const eventFilters = [{ value: '', label: 'All events' }, ...eventTypes.map(([type]) => ({ value: type, label: type }))];
const recordLink = (path, id) => `${path}?record=${encodeURIComponent(id)}`;

function calendarDate(year, month, day = 1) {
  return new Date(Date.UTC(year, month, day));
}

export default function CalendarPage() {
  const { language, t, formatDate } = useLanguage();
  const { activeRole, engagements, documents, tasks, communications, invoices } = useCrm();
  const { data, error, reload } = useWorkspaceData(activeRole.permissions.reservationsManage ? '/reservations' : null);
  const today = todayKey();
  const [visibleMonth, setVisibleMonth] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState('');
  const [kind, setKind] = useState('');
  const [showCompleted, setShowCompleted] = useState(true);
  const [year, month] = visibleMonth.split('-').map(Number);
  const first = calendarDate(year, month - 1);
  const firstDay = first.getUTCDay();
  const daysInMonth = calendarDate(year, month, 0).getUTCDate();
  const days = Array.from({ length: Math.ceil((firstDay + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = calendarDate(year, month - 1, index + 1 - firstDay);
    return { date: day.toISOString().slice(0, 10), day: day.getUTCDate(), inMonth: day.getUTCMonth() === month - 1 };
  });
  const monthLabel = new Intl.DateTimeFormat(language, { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(first);
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' });
  const reservations = data?.reservations ?? [];
  const events = [
    ...tasks.map((item) => ({
      id: `task-${item.id}`, type: 'Task', date: item.dueFullDate, title: item.title, detail: item.clientName || item.assignee,
      to: recordLink('/tasks', item.id), status: item.status, completed: item.status === 'Completed',
    })),
    ...engagements.flatMap((item) => [
      {
        id: `contract-${item.id}`, type: 'Contract end', date: item.contractEnd, title: t(item.serviceName), detail: item.clientName,
        to: recordLink('/services', item.id), status: item.status, completed: item.status === 'Completed',
      },
      ...(item.progress?.stages ?? []).map((stage) => ({
        id: `stage-${item.id}-${stage.id}`, type: 'Service stage', date: stage.dueDate, title: t(stage.label),
        detail: `${item.clientName} · ${t(item.serviceName)}`, to: `/services?progress=${encodeURIComponent(item.id)}`,
        status: stage.status, completed: stage.status === 'Completed',
      })),
    ]),
    ...documents.map((item) => ({
      id: `document-${item.id}`, type: 'Document', date: item.dueDate, title: item.documentName, detail: item.clientName,
      to: recordLink('/documents', item.id), status: item.status, completed: item.status === 'Received',
    })),
    ...communications.map((item) => ({
      id: `follow-up-${item.id}`, type: 'Follow-up', date: item.followUpFullDate, title: item.calendarTask || item.summary,
      detail: item.clientName, to: recordLink('/communications', item.id), status: item.status,
      completed: item.statusType === 'completed',
    })),
    ...invoices.map((item) => ({
      id: `invoice-${item.id}`, type: 'Invoice', date: item.dueFullDate, title: item.id, detail: item.clientName,
      to: recordLink('/billing', item.id), status: item.status, completed: item.balance <= 0,
    })),
    ...reservations.filter((item) => ['Scheduled', 'Converted'].includes(item.status)).map((item) => ({
      id: `reservation-${item.id}`, type: 'Reservation', date: item.appointmentDate, title: item.companyName,
      detail: item.fullName, to: recordLink('/reservations', item.id), status: item.status, completed: item.status === 'Converted',
    })),
  ];
  const byDate = new Map();
  for (const event of events) {
    if ((kind && event.type !== kind) || (!showCompleted && event.completed)) continue;
    const day = dateKey(event.date);
    if (!day) continue;
    if (!byDate.has(day)) byDate.set(day, []);
    byDate.get(day).push(event);
  }
  const groups = selected
    ? (byDate.has(selected) ? [[selected, byDate.get(selected)]] : [])
    : [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b));

  function selectDay(date) {
    setVisibleMonth(date.slice(0, 7));
    setSelected(date);
  }

  function moveMonth(offset) {
    setVisibleMonth(calendarDate(year, month - 1 + offset).toISOString().slice(0, 7));
    setSelected('');
    reload();
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("Calendar")} subtitle={t("Plan tasks, service milestones, follow-ups, and client deadlines.")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FilterSelect value={kind} onChange={setKind} options={eventFilters} label="Event type" />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#5A5268]">
            <input type="checkbox" checked={showCompleted} onChange={(event) => setShowCompleted(event.target.checked)} className="accent-[#401457]" />
            {t("Show completed")}
          </label>
        </div>
        <SecondaryButton onClick={() => { selectDay(today); reload(); }}>{t("Today")}</SecondaryButton>
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#FDF4E3] px-4 py-3 text-sm text-[#76480D]" role="status">
          {t("Reservation appointments could not be loaded.")}
          <button type="button" onClick={reload} className="font-semibold underline">{t("Retry")}</button>
        </div>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(16rem,1fr)]">
        <section aria-label={t("Monthly calendar")} className="min-w-0 overflow-hidden rounded-2xl border border-[#ECE9F1] bg-white">
          <div className="flex items-center justify-between border-b border-[#ECE9F1] px-3 py-3 sm:px-5">
            <button type="button" onClick={() => moveMonth(-1)} aria-label={t("Previous month")} className="toolbar-button"><ChevronLeft size={20} /></button>
            <h2 className="text-base font-bold text-[#1E1926]" aria-live="polite">{monthLabel}</h2>
            <button type="button" onClick={() => moveMonth(1)} aria-label={t("Next month")} className="toolbar-button"><ChevronRight size={20} /></button>
          </div>
          <div className="grid grid-cols-7 bg-[#FAF9FC]">
            {Array.from({ length: 7 }, (_, index) => {
              const label = weekday.format(calendarDate(2024, 0, 7 + index));
              return <div key={index} className="overflow-hidden py-3 text-center text-[11px] font-semibold text-[#665D74] sm:text-xs">{label}</div>;
            })}
          </div>
          <div className="grid grid-cols-7 gap-px border-t border-[#ECE9F1] bg-[#ECE9F1]">
            {days.map(({ date, day, inMonth }) => {
              const entries = byDate.get(date) ?? [];
              const isSelected = selected === date;
              return (
                <button
                  key={date}
                  type="button"
                  aria-label={t`${formatDate(date, true, dateLabel(date))} · ${entries.length} events`}
                  aria-pressed={isSelected}
                  aria-current={date === today ? 'date' : undefined}
                  onClick={() => selectDay(date)}
                  className={`min-w-0 min-h-14 p-1 text-left hover:bg-[#F8F5FB] focus-visible:z-10 sm:min-h-20 sm:p-2 ${isSelected ? 'bg-[#F3ECF8] ring-1 ring-inset ring-[#AB8CBC]' : inMonth ? 'bg-white' : 'bg-[#FAF9FC]'}`}
                >
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${date === today ? 'bg-[#401457] text-white' : inMonth ? 'text-[#2D2638]' : 'text-[#766E84]'}`}>{day}</span>
                  <span aria-hidden="true" className="mt-1 flex min-h-2 flex-wrap items-center gap-0.5 sm:gap-1">
                    {entries.slice(0, 4).map((event) => <span key={event.id} className={`h-1.5 w-1.5 rounded-full ${types.get(event.type)}`} />)}
                    {entries.length > 4 && <span className="text-[9px] leading-none text-[#665D74]">+${entries.length - 4}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        <section aria-labelledby="calendar-events" className="min-w-0 overflow-hidden rounded-2xl border border-[#ECE9F1] bg-white">
          <div className="flex min-h-15 flex-wrap items-center justify-between gap-2 border-b border-[#ECE9F1] px-4 py-3 sm:px-5">
            <h2 id="calendar-events" className="text-base font-bold text-[#1E1926]" aria-live="polite">
              {selected ? formatDate(selected, true, dateLabel(selected)) : t("All events")}
            </h2>
            {selected && (
              <button type="button" className="auth-link text-sm" onClick={() => setSelected('')}>{t("All dates")}</button>
            )}
          </div>
          {groups.length ? (
            <div className="lg:max-h-[30rem] lg:overflow-y-auto">
              {groups.map(([date, entries]) => (
                <div key={date}>
                  {!selected && (
                    <h3 className="bg-[#FAF9FC] px-4 py-2 text-xs font-semibold text-[#665D74] sm:px-5">
                      <time dateTime={date}>{formatDate(date, true, dateLabel(date))}</time>
                    </h3>
                  )}
                  <ul className="divide-y divide-[#F1EFF5] px-4 sm:px-5">
                    {entries.map((event) => (
                      <li key={event.id}>
                        <Link className="flex flex-wrap items-center justify-between gap-2 rounded-lg py-3 hover:bg-[#FAF9FC]" to={event.to}>
                          <span className="min-w-0 flex-1 basis-36">
                            <span className="flex items-center gap-2 text-xs text-[#665D74]">
                              <span className={`h-2 w-2 shrink-0 rounded-full ${types.get(event.type)}`} aria-hidden="true" />{t(event.type)}
                            </span>
                            <span className="mt-0.5 block break-words text-sm font-semibold text-[#1E1926]">{event.title}</span>
                            {event.detail && <span className="block break-words text-xs text-[#766E84]">{event.detail}</span>}
                          </span>
                          {event.status && <StatusBadge label={event.status} />}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="p-5 text-sm text-[#766E84]">{t(selected ? "No events for this day." : "No events match your filters.")}</p>
          )}
        </section>
      </div>
    </div>
  );
}
