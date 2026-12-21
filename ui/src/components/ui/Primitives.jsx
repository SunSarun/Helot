import { useLanguage } from '../../locales/language';
import { useEffect, useId, useRef } from 'react';
import { initialsOf, useAvatarSource } from '../../lib/avatars';
import { useChangesLocked } from '../../context/CrmContext';
import { CHANGES_LOCKED_MESSAGE } from '../../lib/workspaceApi';
import { ChevronDown, Search, X, UsersRound, BriefcaseBusiness, FileStack, ReceiptText, CalendarCheck, CircleCheck, Clock3, CircleAlert, MessagesSquare, ShieldCheck, ChartNoAxesColumn } from 'lucide-react';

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
  Active: 'bg-[#F3ECF8] text-[#5B2B79]',
  Invited: 'bg-[#FDF2DC] text-[#9A6314]',
  Pending: 'bg-[#FDF2DC] text-[#9A6314]',
  Partial: 'bg-[#FDF2DC] text-[#9A6314]',
  'Awaiting reply': 'bg-[#FDF2DC] text-[#9A6314]',
  Inactive: 'bg-[#F1EFF5] text-[#6D667A]',
  Unpaid: 'bg-[#F1EFF5] text-[#6D667A]',
  Normal: 'bg-[#F1EFF5] text-[#625A70]',
  Completed: 'bg-[#E6F4EC] text-[#1E6F43]',
  Allowed: 'bg-[#E6F4EC] text-[#1E6F43]',
  Restricted: 'bg-[#FCE9ED] text-[#A42843]',
  Done: 'bg-[#E6F4EC] text-[#1E6F43]',
  Paid: 'bg-[#E6F4EC] text-[#1E6F43]',
  Received: 'bg-[#E6F4EC] text-[#1E6F43]',
  Submitted: 'bg-[#E6F3F2] text-[#146C66]',
  Missing: 'bg-[#FCE9ED] text-[#A42843]',
  Overdue: 'bg-[#FCE9ED] text-[#A42843]',
  High: 'bg-[#FCE9ED] text-[#A42843]',
  followup: 'bg-[#E6F3F2] text-[#146C66]',
  'Not Started': 'bg-[#F1EFF5] text-[#625A70]',
  'In Progress': 'bg-[#E6F3F2] text-[#146C66]',
  Review: 'bg-[#FDF2DC] text-[#9A6314]',
  Draft: 'bg-[#F3ECF8] text-[#5B2B79]',
  Archived: 'bg-[#F1EFF5] text-[#6D667A]',
  Sent: 'bg-[#E6F4EC] text-[#1E6F43]',
  Skipped: 'bg-[#F1EFF5] text-[#6D667A]',
  Subscribed: 'bg-[#E6F4EC] text-[#1E6F43]',
  Unsubscribed: 'bg-[#FCE9ED] text-[#A42843]',
  Approved: 'bg-[#E6F4EC] text-[#1E6F43]',
  Declined: 'bg-[#FCE9ED] text-[#A42843]',
  Cancelled: 'bg-[#F1EFF5] text-[#6D667A]',
  // Roles in a client company's portal: the admin (its primary contact's login) and colleagues.
  Admin: 'bg-[#E6F3F2] text-[#146C66]',
  'Company admin': 'bg-[#E6F3F2] text-[#146C66]',
  User: 'bg-[#F1EFF5] text-[#625A70]',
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
        className={`min-h-10 w-full appearance-none rounded-xl border border-[#E5E1ED] py-2 pl-3 pr-9 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${style}`}>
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

export function KpiCard({
  code,
  iconBg = 'bg-[#F3ECF8]',
  iconText = 'text-[#4F2170]',
  label,
  value,
  subtext,
  subtextColor = 'text-[#766E84]',
  onClick,
}) {
  const Element = onClick ? 'button' : 'div';
  const Icon = KPI_ICONS[code] || ChartNoAxesColumn;
  return (
    <Element
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`bg-white rounded-2xl border border-[#ECE9F1] px-5 py-4 shadow-[0_1px_2px_rgba(25,12,42,0.05)] flex items-start gap-3.5 w-full text-left transition-all ${
        onClick ? 'cursor-pointer hover:border-[#D9CFE6] hover:shadow-sm' : ''
      }`}
    >
      <div
        className={`w-10 h-10 rounded-xl ${iconBg} ${iconText} flex items-center justify-center font-bold text-xs tracking-tight shrink-0 mt-0.5`}
      >
        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#665D74]">{label}</p>
        <p className="text-[28px] sm:text-[30px] font-bold text-[#1E1926] leading-tight tracking-tight mt-0.5">
          {value}
        </p>
        {subtext && <p className={`text-xs font-medium mt-1 ${subtextColor}`}>{subtext}</p>}
      </div>
    </Element>
  );
}

// Initials, or the person's or company's picture when ``src`` is set: a data: URL or an
// API picture path (/photos/...), which loads once and is shared by every avatar.
export function AvatarMonogram({
  initials,
  src,
  bg = 'bg-[#F3ECF8]',
  text = 'text-[#4F2170]',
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
  // The × clears the search and keeps the cursor in the box. Escape clears it too, and only
  // closes a surrounding window when the box is already empty.
  const clear = () => { onChange(''); input.current?.focus(); };
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-[#8E869C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        ref={input}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) { e.stopPropagation(); onChange(''); }
        }}
        placeholder={t(placeholder)}
        aria-label={t(placeholder).replace(/[.…]+$/, "")}
        className="w-full pl-9 pr-9 py-2.5 text-sm bg-[#F5F4F8] text-[#1E1926] placeholder-[#8E869C] rounded-xl border border-transparent focus:border-[#401457]/25 focus:bg-white outline-none transition-all"
      />
      {value && (
        <button type="button" onClick={clear} aria-label={t('Clear search')} title={t('Clear search')}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8E869C] hover:bg-[#ECE9F1] hover:text-[#1E1926] focus-visible:outline-2 focus-visible:outline-[#6A3A8C]">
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
        className="appearance-none w-full pl-4 pr-9 py-2.5 text-sm font-medium text-[#2D2638] bg-white border border-[#E5E1ED] rounded-xl hover:border-[#CFC7DC] focus:border-[#401457]/40 outline-none cursor-pointer transition-colors"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {t(opt.label)}
          </option>
        ))}
      </select>
      <ChevronDown className="w-4 h-4 text-[#766E84] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 className="text-[28px] sm:text-[30px] font-bold text-[#1E1926] tracking-tight leading-tight">
          {title}
        </h1>
        {subtitle && <p className="text-sm text-[#766E84] mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap shrink-0">{actions}</div>}
    </div>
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A0B24]/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`bg-white w-full ${maxWidth} rounded-2xl border border-[#ECE9F1] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#ECE9F1] flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-[#1E1926]">{title}</h2>
            {subtitle && <p className="text-xs text-[#766E84] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#766E84] hover:text-[#1E1926] hover:bg-[#F5F4F8] transition-colors"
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
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#401457] hover:bg-[#320E45] active:scale-[0.99] text-white text-sm font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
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
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white hover:bg-[#F8F7FA] text-[#2D2638] border border-[#E4E0EC] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
}
