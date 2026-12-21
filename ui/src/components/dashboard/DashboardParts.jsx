import { useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { dateLabel, todayKey } from '../../lib/dates';

// Shared pieces of the staff and client dashboards: a greeting, a row of key numbers,
// the to-do list and the dates coming up. Colours come from the existing palette, so
// they follow the dark theme mappings in appearance.css.

const TONES = {
  overdue: { chip: 'bg-[#FCE9ED] text-[#A42843]', icon: 'bg-[#FCE9ED] text-[#A42843]' },
  today: { chip: 'bg-[#FDF4E3] text-[#9A6314]', icon: 'bg-[#FDF4E3] text-[#9A6314]' },
  soon: { chip: 'bg-[#F1EFF5] text-[#4E465C]', icon: 'bg-[#F3ECF8] text-[#4F2170]' },
  review: { chip: 'bg-[#E6F4F2] text-[#0F6B66]', icon: 'bg-[#E6F4F2] text-[#0F6B66]' },
  bill: { chip: 'bg-[#F3ECF8] text-[#4F2170]', icon: 'bg-[#F3ECF8] text-[#4F2170]' },
  request: { chip: 'bg-[#E4EFFB] text-[#245888]', icon: 'bg-[#E4EFFB] text-[#245888]' },
};

export function DashboardHeader({ title, summary, actions }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="break-words text-[26px] font-bold leading-tight tracking-tight text-[#1E1926] sm:text-[30px]">{title}</h1>
        {summary && <p className="mt-1.5 text-sm text-[#665D74]">{summary}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

const NOTE_TONES = { alert: 'text-[#A42843]', good: 'text-[#0F6B66]', muted: 'text-[#766E84]' };

// Key numbers. Each tile opens the page that holds those records.
export function StatTiles({ items, label }) {
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  return (
    <section aria-label={label} className={`grid grid-cols-2 gap-3 ${shown.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
      {shown.map(({ key, label: tileLabel, value, note, noteTone = 'muted', to, icon: Icon }) => (
        <Link key={key} to={to} className="group min-w-0 rounded-2xl border border-[#ECE9F1] bg-white px-4 py-3.5 transition-colors hover:bg-[#FAF9FC] sm:px-5 sm:py-4">
          <span className="flex items-start gap-2 text-xs font-medium leading-snug text-[#665D74]">
            {Icon && <Icon size={15} strokeWidth={1.9} className="mt-px shrink-0 text-[#4F2170]" aria-hidden="true" />}
            <span className="min-w-0 break-words">{tileLabel}</span>
          </span>
          <span className="mt-1.5 block truncate text-[22px] font-bold leading-tight tracking-tight text-[#1E1926] tabular-nums sm:text-[26px]">{value}</span>
          {note && <span className={`mt-0.5 block truncate text-xs font-medium ${NOTE_TONES[noteTone]}`}>{note}</span>}
        </Link>
      ))}
    </section>
  );
}

function Panel({ title, count, action, children, className = '' }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-[#ECE9F1] bg-white ${className}`} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pt-4 sm:px-6">
        <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#1E1926]">
          {title}
          {count > 0 && <span className="rounded-full bg-[#F3ECF8] px-2 py-0.5 text-xs font-bold text-[#4F2170] tabular-nums">{count}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PanelLink({ to, children }) {
  return <Link to={to} className="text-sm font-semibold text-[#401457] hover:underline">{children}</Link>;
}

// The to-do list. Items: { id, group, tone, chip, title, detail, to, icon, date }.
export function TodoPanel({ title, items, groups = [], emptyTitle, emptyText, limit = 8, action }) {
  const { t } = useLanguage();
  const [group, setGroup] = useState('');
  const [expanded, setExpanded] = useState(false);
  const present = groups.filter(({ key }) => items.some((item) => item.group === key));
  const filtered = group ? items.filter((item) => item.group === group) : items;
  const shown = expanded ? filtered : filtered.slice(0, limit);

  return (
    <Panel title={title} count={items.length} action={action}>
      {present.length > 1 && (
        <div role="group" aria-label={t('Show')} className="flex flex-wrap gap-1.5 px-5 pt-3 sm:px-6">
          {[{ key: '', label: 'All' }, ...present].map(({ key, label }) => {
            const count = key ? items.filter((item) => item.group === key).length : items.length;
            return (
              <button
                key={key || 'all'}
                type="button"
                aria-pressed={group === key}
                onClick={() => { setGroup(key); setExpanded(false); }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${group === key ? 'bg-[#401457] text-white' : 'bg-[#F1EFF5] text-[#4E465C] hover:bg-[#F3ECF8]'}`}
              >
                {t(label)} <span className="tabular-nums opacity-80">{count}</span>
              </button>
            );
          })}
        </div>
      )}
      {shown.length ? (
        <ul className="mt-2 divide-y divide-[#F1EFF5] pb-2">
          {shown.map(({ id, tone, chip, title: itemTitle, detail, to, icon: Icon }) => {
            const style = TONES[tone] || TONES.soon;
            return (
              <li key={id} className="flex items-center pl-4">
                <Link to={to} className="flex min-w-0 flex-1 items-center gap-3 px-5 py-3 transition-colors hover:bg-[#FAF9FC] sm:px-6">
                  {Icon && <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${style.icon}`}><Icon size={17} strokeWidth={1.9} aria-hidden="true" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[#1E1926]">{itemTitle}</span>
                    {detail && <span className="block truncate text-xs text-[#766E84]">{detail}</span>}
                  </span>
                  {chip && <span className={`hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:inline-block ${style.chip}`}>{chip}</span>}
                  <ChevronRight size={16} className="shrink-0 text-[#8E869C]" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-1.5 px-6 pb-10 pt-8 text-center">
          <CheckCircle2 size={30} strokeWidth={1.7} className="text-[#0F6B66]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#1E1926]">{emptyTitle}</p>
          {emptyText && <p className="max-w-sm text-xs text-[#766E84]">{emptyText}</p>}
        </div>
      )}
      {filtered.length > limit && (
        <div className="border-t border-[#F1EFF5] px-5 py-3 sm:px-6">
          <button type="button" className="text-sm font-semibold text-[#401457] hover:underline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? t('Show fewer') : t`Show all ${filtered.length}`}
          </button>
        </div>
      )}
    </Panel>
  );
}

const DOTS = { task: 'bg-[#401457]', government: 'bg-amber-500', meeting: 'bg-sky-600', document: 'bg-teal-600', contract: 'bg-rose-500', invoice: 'bg-emerald-600' };

// Dates coming up, grouped by day. Items: { id, date, title, detail, to, kind }.
export function AgendaPanel({ title, items, action, emptyText, limit = 8 }) {
  const { t, formatDate } = useLanguage();
  const shown = [...items].sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit);
  const days = [];
  for (const item of shown) {
    if (days.at(-1)?.date !== item.date) days.push({ date: item.date, items: [] });
    days.at(-1).items.push(item);
  }
  const dayName = (key) => {
    if (key === todayKey()) return t('Today');
    if (key === todayKey(1)) return t('Tomorrow');
    return formatDate(key, false, dateLabel(key, false));
  };

  return (
    <Panel title={title} action={action}>
      {days.length ? (
        <ol className="space-y-4 px-5 pb-5 pt-3 sm:px-6">
          {days.map((day) => (
            <li key={day.date}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">{dayName(day.date)}</p>
              <ul className="mt-1 space-y-0.5">
                {day.items.map((item) => {
                  const body = (
                    <>
                      <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${DOTS[item.kind] || DOTS.task}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-[#2D2638]">{item.title}</span>
                        {item.detail && <span className="block truncate text-xs text-[#766E84]">{item.detail}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={item.id} className="flex items-center gap-3">
                      {item.to
                        ? <Link to={item.to} className="-mx-2 flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[#FAF9FC]">{body}</Link>
                        : <div className="flex min-w-0 flex-1 items-start gap-2.5 py-1.5">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      ) : <p className="px-5 pb-6 pt-3 text-sm text-[#766E84] sm:px-6">{emptyText}</p>}
    </Panel>
  );
}

export { Panel };
