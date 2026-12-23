import { useLanguage } from '../../locales/language';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { initialsOf, useAvatarSource } from '../../lib/avatars';
import { useChangesLocked } from '../../context/CrmContext';
import { CHANGES_LOCKED_MESSAGE } from '../../lib/workspaceApi';
import { ChevronDown, ChevronLeft, ChevronRight, Search, X, UsersRound, BriefcaseBusiness, FileStack, ReceiptText, CalendarCheck, CircleCheck, Clock3, CircleAlert, MessagesSquare, ShieldCheck, ChartNoAxesColumn } from 'lucide-react';

const KPI_ICONS = {
  CL: UsersRound, SV: BriefcaseBusiness, DOC: FileStack, $: ReceiptText,
  OK: CircleCheck, RV: Clock3, '!': CircleAlert, WK: CalendarCheck,
  RC: BriefcaseBusiness, PA: Clock3, EX: CalendarCheck, TSK: CalendarCheck,
  I: ChartNoAxesColumn, F: CalendarCheck, A: Clock3, O: CircleAlert,
  D: CalendarCheck, L: Clock3, W: UsersRound, S: UsersRound,
  N: UsersRound, T: CalendarCheck, P: ReceiptText, C: MessagesSquare,
  U: ShieldCheck,
};

const STATUS_STYLES = {
  Active: 'bg-brand-soft text-brand-text',
  Invited: 'bg-warning-soft text-warning',
  Pending: 'bg-warning-soft text-warning',
  Partial: 'bg-warning-soft text-warning',
  'Awaiting reply': 'bg-warning-soft text-warning',
  Inactive: 'bg-tint text-muted',
  Unpaid: 'bg-tint text-muted',
  Normal: 'bg-tint text-muted',
  Completed: 'bg-success-soft text-success',
  Allowed: 'bg-success-soft text-success',
  Restricted: 'bg-danger-soft text-danger',
  Done: 'bg-success-soft text-success',
  Paid: 'bg-success-soft text-success',
  Received: 'bg-success-soft text-success',
  Submitted: 'bg-teal-soft text-teal',
  Missing: 'bg-danger-soft text-danger',
  Overdue: 'bg-danger-soft text-danger',
  High: 'bg-danger-soft text-danger',
  followup: 'bg-teal-soft text-teal',
  'Not Started': 'bg-tint text-muted',
  'In Progress': 'bg-teal-soft text-teal',
  Review: 'bg-warning-soft text-warning',
  Draft: 'bg-brand-soft text-brand-text',
  Archived: 'bg-tint text-muted',
  Sent: 'bg-success-soft text-success',
  Skipped: 'bg-tint text-muted',
  Subscribed: 'bg-success-soft text-success',
  Unsubscribed: 'bg-danger-soft text-danger',
  Approved: 'bg-success-soft text-success',
  Declined: 'bg-danger-soft text-danger',
  Cancelled: 'bg-tint text-muted',
  // Roles in a client company's portal: the admin (its primary contact's login) and colleagues.
  Admin: 'bg-teal-soft text-teal',
  'Company admin': 'bg-teal-soft text-teal',
  User: 'bg-tint text-muted',
};
const DEFAULT_STATUS_STYLE = STATUS_STYLES.Active;

export function StatusBadge({ label, variant, className = '', onClick, actionLabel }) {
  const { t } = useLanguage();
  const Element = onClick ? 'button' : 'span';
  const style = STATUS_STYLES[variant || label] || DEFAULT_STATUS_STYLE;
  const buttonStyle = onClick ? 'min-h-8 cursor-pointer gap-1.5 transition-colors hover:ring-1 hover:ring-current focus-visible:outline-2 focus-visible:outline-offset-2' : '';
  return (
    <Element
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-haspopup={onClick ? 'dialog' : undefined}
      aria-label={actionLabel ? `${actionLabel} · ${t(label)}` : undefined}
      className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${style} ${buttonStyle} ${className}`}
    >
      {t(label)}
      {onClick && <ChevronDown size={14} aria-hidden="true" />}
    </Element>
  );
}

export function StatusSelect({ id, value, options, onChange, disabled, className = '', 'aria-label': ariaLabel }) {
  const { t } = useLanguage();
  const style = STATUS_STYLES[value] || DEFAULT_STATUS_STYLE;
  return (
    <span className={`relative block ${className}`}>
      <select id={id} value={value} onChange={onChange} disabled={disabled} aria-label={ariaLabel}
        className={`min-h-10 w-full appearance-none rounded-xl border border-line py-2 pl-3 pr-9 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${style}`}>
        {options.map((option) => <option key={option} value={option}>{t(option)}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
    </span>
  );
}

export function StatusChoice({ label, selected, disabled, onClick }) {
  const { t } = useLanguage();
  const style = STATUS_STYLES[label] || DEFAULT_STATUS_STYLE;
  return (
    <button type="button" aria-pressed={selected} disabled={selected || disabled} onClick={onClick}
      className={`min-h-9 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors enabled:cursor-pointer enabled:hover:ring-1 enabled:hover:ring-current focus-visible:outline-2 focus-visible:outline-offset-2 ${style} ${selected ? 'ring-2 ring-inset ring-current' : ''}`}>
      {t(label)}
    </button>
  );
}

// A key number: what it counts, the number, and a short note under it. The icon names the kind of record
// (pass ``icon``; ``code`` is the older short name for one). With ``onClick`` it opens the records it counts.
export function KpiCard({
  code,
  icon,
  iconBg = 'bg-brand-soft',
  iconText = 'text-brand-text',
  label,
  value,
  subtext,
  subtextColor = 'text-muted',
  onClick,
}) {
  const Element = onClick ? 'button' : 'div';
  const Icon = icon || KPI_ICONS[code] || ChartNoAxesColumn;
  return (
    <Element
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex w-full min-w-0 items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-4 text-left shadow-card sm:p-5 ${
        onClick ? 'cursor-pointer transition-colors hover:border-line-strong hover:bg-inset' : ''
      }`}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-medium leading-snug text-muted">{label}</p>
        <p className="mt-1.5 break-words text-xl font-semibold leading-tight tracking-tight text-ink tabular-nums sm:text-2xl">{value}</p>
        {subtext && <p className={`mt-1 text-xs font-medium ${subtextColor}`}>{subtext}</p>}
      </div>
      {/* Phones show two cards a row, without the icon. */}
      <span className={`hidden size-9 shrink-0 place-items-center rounded-xl sm:grid ${iconBg} ${iconText}`}>
        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      </span>
    </Element>
  );
}

// Initials, or the person's or company's picture when ``src`` is set: a data: URL or an
// API picture path (/photos/...), which loads once and is shared by every avatar.
export function AvatarMonogram({
  initials,
  src,
  bg = 'bg-brand-soft',
  text = 'text-brand-text',
  size = 'md',
}) {
  const picture = useAvatarSource(src);
  const sizes = {
    xs: 'w-5 h-5 text-[9px] rounded-full',
    sm: 'w-7 h-7 text-[11px] rounded-full',
    md: 'w-9 h-9 text-xs rounded-xl',
    lg: 'w-16 h-16 text-lg rounded-2xl',
    circle: 'w-9 h-9 text-xs rounded-full',
  };
  // A span, so an avatar is valid inside a paragraph or a name chip as well as a block.
  return (
    <span
      className={`${sizes[size] || sizes.md} ${bg} ${text} font-bold flex items-center justify-center shrink-0 select-none overflow-hidden`}
    >
      {picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  );
}

// A person's name with their small avatar, for lists of names such as service agents.
export function PersonChip({ name, photo }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <AvatarMonogram initials={initialsOf(name)} src={photo} size="xs" />
      <span className="truncate">{name}</span>
    </span>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search...', className = '' }) {
  const { t } = useLanguage();
  const input = useRef(null);
  // While someone types, the box shows its own text: a page that keeps the search in its address gets the
  // new value a moment later, and fast typing would lose letters.
  const [draft, setDraft] = useState(null);
  const shown = draft ?? value;
  const change = (text) => { setDraft(text); onChange(text); };
  // The × clears the search and keeps the cursor in the box. Escape clears it too, and only
  // closes a surrounding window when the box is already empty.
  const clear = () => { change(''); input.current?.focus(); };
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-faint absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        ref={input}
        type="text"
        value={shown}
        onChange={(e) => change(e.target.value)}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && shown) { e.stopPropagation(); change(''); }
        }}
        placeholder={t(placeholder)}
        aria-label={t(placeholder).replace(/[.…]+$/, "")}
        className="h-10 w-full rounded-lg border border-line bg-field pl-9 pr-9 text-sm text-ink placeholder-faint outline-none transition-colors hover:border-line-strong focus:border-focus"
      />
      {shown && (
        <button type="button" onClick={clear} aria-label={t('Clear search')} title={t('Clear search')}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-faint hover:bg-tint-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-focus">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function FilterSelect({ value, onChange, options, label, className = '' }) {
  const { t } = useLanguage();
  return (
    <div className={`relative ${className}`}>
      <select
        aria-label={t(label || options[0]?.label || "Filter")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-line bg-field pl-3.5 pr-9 text-sm font-medium text-ink outline-none transition-colors hover:border-line-strong focus:border-focus"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {t(opt.label)}
          </option>
        ))}
      </select>
      <ChevronDown className="w-4 h-4 text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );
}

// The top of every page: its name, one line on what it is for, and the page's actions (the main one last).
export function PageHeader({ title, subtitle, actions }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

// A row of key numbers under the page header. Four to a row on wide screens, two on phones.
export function KpiRow({ children, className = '' }) {
  return <div className={`grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 ${className}`}>{children}</div>;
}

// A white panel. Lists, forms and summaries each sit in one; a list's search and filters go at its top
// (Toolbar), its title above them (CardHeader) and its pages at the bottom (Pagination).
export function Card({ as: Element = 'section', className = '', children, ...props }) {
  return (
    <Element className={`min-w-0 rounded-2xl border border-line bg-surface shadow-card ${className}`} {...props}>
      {children}
    </Element>
  );
}

// A card's title, with a count or a line of description, and actions on the right.
export function CardHeader({ id, title, count, description, actions, className = '' }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 ${className}`}>
      <div className="min-w-0">
        <h2 id={id} className="flex flex-wrap items-baseline gap-x-2 text-base font-semibold text-ink">
          {title}
          {count != null && <span className="text-sm font-medium text-muted tabular-nums">{count}</span>}
        </h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// The search and filters of the list below, at the top of its card. ``summary`` (such as "12 clients")
// goes to the right; ``bordered={false}`` for a toolbar that is a card of its own (the task board's).
export function Toolbar({ children, summary, bordered = true, className = '' }) {
  return (
    <div className={`flex flex-col gap-2.5 px-5 py-3 sm:flex-row sm:flex-wrap sm:items-center ${bordered ? 'border-b border-line' : ''} ${className}`}>
      {children}
      {summary != null && <p className="shrink-0 text-xs font-medium text-muted tabular-nums sm:ml-auto">{summary}</p>}
    </div>
  );
}

// Two or three views of the same records (Clients to collect / All invoices): a row of tabs in a tray.
export function SegmentedTabs({ label, value, onChange, options, className = '' }) {
  return (
    <div role="tablist" aria-label={label} className={`inline-flex w-fit max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-lg bg-tint p-1 ${className}`}>
      {options.map((option) => (
        <button key={option.value} type="button" role="tab" aria-selected={value === option.value} onClick={() => onChange(option.value)}
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors cursor-pointer ${
            value === option.value ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'}`}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

// Rows on one page of a long list, the same on every page of the workspace.
export const PAGE_SIZE = 20;

// Pages of a long list: which rows are showing, and the page buttons. Nothing shows for a single page.
export function Pagination({ page, pageSize, total, onChange }) {
  const { t } = useLanguage();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const step = 'grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-tint hover:text-ink disabled:pointer-events-none disabled:opacity-40 cursor-pointer';
  return (
    <nav aria-label={t('Pages')} className="flex flex-col gap-3 border-t border-line px-5 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
      <p className="tabular-nums">{t`${first}–${last} of ${total}`}</p>
      <div className="flex items-center gap-1">
        <button type="button" className={step} disabled={page === 1} onClick={() => onChange(page - 1)} aria-label={t('Previous page')}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
          <button key={number} type="button" onClick={() => onChange(number)} aria-current={number === page ? 'page' : undefined}
            className={`size-8 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${number === page ? 'bg-brand text-white' : 'text-body hover:bg-tint'}`}>
            {number}
          </button>
        ))}
        <button type="button" className={step} disabled={page === pages} onClick={() => onChange(page + 1)} aria-label={t('Next page')}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  const { t } = useLanguage();
  const dialog = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => {
      // The first field, or in a group of radio buttons the chosen one.
      const firstField = dialog.current?.querySelector('input:not([type="hidden"]):not([type="radio"]:not(:checked)), select, textarea');
      (firstField || dialog.current)?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open]);

  // A pressed button that then disappears drops focus to the page, out of the window's own key handler:
  // Escape still closes the window on top.
  const closeOnStrayEscape = useEffectEvent((event) => {
    if (event.key !== 'Escape' || document.activeElement !== document.body) return;
    if ([...document.querySelectorAll('[role="dialog"]')].at(-1) === dialog.current) onClose();
  });
  useEffect(() => {
    if (!open) return undefined;
    document.addEventListener('keydown', closeOnStrayEscape);
    return () => document.removeEventListener('keydown', closeOnStrayEscape);
  }, [open]);

  if (!open) return null;
  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.current.querySelectorAll('button, a[href], input, select, textarea')]
      .filter((node) => !node.disabled && node.getClientRects().length);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && [first, dialog.current].includes(document.activeElement)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  // text-left, whitespace-normal: a window opened from a table's buttons must not take on the cell's text layout.
  return (
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`modal-panel bg-surface w-full ${maxWidth} rounded-2xl border border-line shadow-2xl overflow-hidden max-h-[min(90vh,100%)] flex flex-col text-left whitespace-normal`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-line flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-ink">{title}</h2>
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-tint transition-colors"
            aria-label={t("Close modal")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// Submit buttons save something, so they wait while the connection is lost (see lockChanges).
function useSubmitLock(type) {
  const { t } = useLanguage();
  const locked = useChangesLocked() && type === 'submit';
  return { locked, title: locked ? t(CHANGES_LOCKED_MESSAGE) : undefined };
}

export function PrimaryButton({ children, onClick, type = 'button', className = '', disabled = false }) {
  const lock = useSubmitLock(type);
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || lock.locked}
      title={lock.title}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover active:scale-[0.99] text-white text-sm font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ children, onClick, type = 'button', className = '', disabled = false, 'aria-label': ariaLabel }) {
  const lock = useSubmitLock(type);
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || lock.locked}
      title={lock.title}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-surface hover:bg-canvas text-ink border border-line text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
}
