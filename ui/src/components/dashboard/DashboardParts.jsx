import { useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { dateLabel, todayKey } from '../../lib/dates';

// Shared pieces of the staff and client dashboards: a greeting, a row of key numbers,
// the to-do list and the dates coming up. Colours come from the existing palette, so
// they follow the dark theme mappings in appearance.css.

const TONES = {
  overdue: { chip: 'bg-danger-soft text-danger', icon: 'bg-danger-soft text-danger' },
  today: { chip: 'bg-warning-soft text-warning', icon: 'bg-warning-soft text-warning' },
  soon: { chip: 'bg-tint text-body', icon: 'bg-brand-soft text-brand-text' },
  review: { chip: 'bg-teal-soft text-teal', icon: 'bg-teal-soft text-teal' },
  bill: { chip: 'bg-brand-soft text-brand-text', icon: 'bg-brand-soft text-brand-text' },
  request: { chip: 'bg-info-soft text-info', icon: 'bg-info-soft text-info' },
};

export function DashboardHeader({ title, summary, actions }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight text-ink">{title}</h1>
        {summary && <p className="mt-1 text-sm text-muted">{summary}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

const NOTE_TONES = { alert: 'text-danger', good: 'text-teal', muted: 'text-muted' };

// Key numbers, drawn like the other pages' (KpiCard). Each tile opens the page that holds those records.
// Phones show two a row, without the icon.
export function StatTiles({ items, label }) {
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  return (
    <section aria-label={label} className={`grid grid-cols-2 gap-3 sm:gap-4 ${shown.length >= 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'}`}>
      {shown.map(({ key, label: tileLabel, value, note, noteTone = 'muted', to, icon: Icon }) => (
        <Link key={key} to={to} className="flex min-w-0 items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-line-strong hover:bg-inset sm:p-5">
          <span className="min-w-0">
            <span className="block break-words text-[13px] font-medium text-muted">{tileLabel}</span>
            <span className="mt-1.5 block truncate text-xl font-semibold leading-tight tracking-tight text-ink tabular-nums sm:text-2xl">{value}</span>
            {note && <span className={`mt-1 block truncate text-xs font-medium ${NOTE_TONES[noteTone]}`}>{note}</span>}
          </span>
          {Icon && (
            <span className="hidden size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-text sm:grid">
              <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
            </span>
          )}
        </Link>
      ))}
    </section>
  );
}

function Panel({ title, count, action, children, className = '' }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-line bg-surface shadow-card ${className}`} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pt-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
          {title}
          {count > 0 && <span className="rounded-full bg-tint px-2 py-0.5 text-xs font-semibold text-muted tabular-nums">{count}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PanelLink({ to, children }) {
  return <Link to={to} className="text-sm font-semibold text-brand-text hover:underline">{children}</Link>;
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
        <div role="group" aria-label={t('Show')} className="flex flex-wrap gap-1.5 px-5 pt-3">
          {[{ key: '', label: 'All' }, ...present].map(({ key, label }) => {
            const count = key ? items.filter((item) => item.group === key).length : items.length;
            return (
              <button
                key={key || 'all'}
                type="button"
                aria-pressed={group === key}
                onClick={() => { setGroup(key); setExpanded(false); }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${group === key ? 'bg-brand text-white' : 'bg-tint text-body hover:bg-brand-soft'}`}
              >
                {t(label)} <span className="tabular-nums opacity-80">{count}</span>
              </button>
            );
          })}
        </div>
      )}
      {shown.length ? (
        <ul className="mt-2 divide-y divide-line-soft pb-2">
          {shown.map(({ id, tone, chip, title: itemTitle, detail, to, icon: Icon }) => {
            const style = TONES[tone] || TONES.soon;
            return (
              <li key={id} className="flex items-center">
                <Link to={to} className="flex min-w-0 flex-1 items-center gap-3 px-5 py-3 transition-colors hover:bg-inset">
                  {Icon && <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${style.icon}`}><Icon size={17} strokeWidth={1.9} aria-hidden="true" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{itemTitle}</span>
                    {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
                  </span>
                  {chip && <span className={`hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:inline-block ${style.chip}`}>{chip}</span>}
                  <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-1.5 px-6 pb-10 pt-8 text-center">
          <CheckCircle2 size={30} strokeWidth={1.7} className="text-teal" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">{emptyTitle}</p>
          {emptyText && <p className="max-w-sm text-xs text-muted">{emptyText}</p>}
        </div>
      )}
      {filtered.length > limit && (
        <div className="border-t border-line-soft px-5 py-3">
          <button type="button" className="text-sm font-semibold text-brand-text hover:underline cursor-pointer" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? t('Show fewer') : t`Show all ${filtered.length}`}
          </button>
        </div>
      )}
    </Panel>
  );
}

const DOTS = { task: 'bg-brand', government: 'bg-warning-solid', meeting: 'bg-info-solid', document: 'bg-teal-solid', contract: 'bg-danger-solid', invoice: 'bg-success-solid' };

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
        <ol className="space-y-4 px-5 pb-5 pt-3">
          {days.map((day) => (
            <li key={day.date}>
              <p className="text-xs font-semibold text-muted">{dayName(day.date)}</p>
              <ul className="mt-1 space-y-0.5">
                {day.items.map((item) => {
                  const body = (
                    <>
                      <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${DOTS[item.kind] || DOTS.task}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                        {item.detail && <span className="block truncate text-xs text-muted">{item.detail}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={item.id} className="flex items-center gap-3">
                      {item.to
                        ? <Link to={item.to} className="-mx-2 flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-inset">{body}</Link>
                        : <div className="flex min-w-0 flex-1 items-start gap-2.5 py-1.5">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      ) : <p className="px-5 pb-6 pt-3 text-sm text-muted">{emptyText}</p>}
    </Panel>
  );
}

export { Panel };
