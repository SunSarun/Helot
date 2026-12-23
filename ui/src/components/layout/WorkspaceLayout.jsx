import QuickPreferences from './QuickPreferences';
import { useLanguage } from '../../locales/language';
import { Fragment, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import {
  Bell, BriefcaseBusiness, CalendarCheck, CalendarDays, ChartColumnIncreasing, CheckCircle2,
  ChevronDown, CircleAlert, FileStack, FolderOpen, History, Info, LayoutDashboard,
  Contact, Inbox, LogOut, Megaphone, Menu, MessagesSquare, Settings, ReceiptText, Search, ShieldCheck, UsersRound, X,
} from 'lucide-react';
import { UploadProgress } from '../ui/UploadProgress';
import { formatMoney } from '../../lib/money';
import { useCrm } from '../../context/CrmContext';
import { dateKey, dateLabel, todayKey } from '../../lib/dates';
import { AvatarMonogram } from '../ui/Primitives';
import { CrmModals } from '../modals/CrmModals';
import { TelegramTabBar } from './TelegramTabBar';
import { ConnectionNotice } from './ConnectionNotice';
import { TwoStepAlert } from './TwoStepAlert';

// Three plain groups, most used first. Each role sees only the pages it can open;
// Settings and Sign out are in the account menu at the top right.
const navigation = [
  { to: '/overview', label: 'Dashboard', icon: LayoutDashboard, section: 'My work' },
  { to: '/tasks', label: 'Tasks', icon: CalendarCheck, access: 'tasksManage', section: 'My work' },
  { to: '/communications', label: 'Messages', icon: MessagesSquare, access: 'internalChat', section: 'My work' },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, access: 'clientsView', section: 'My work' },
  { to: '/files', label: 'Files', icon: FolderOpen, section: 'My work' },
  { to: '/clients', label: 'Clients', icon: UsersRound, section: 'Clients' },
  { to: '/services', label: 'Services', icon: BriefcaseBusiness, access: 'servicesManage', section: 'Clients' },
  { to: '/documents', label: 'Documents', icon: FileStack, access: 'confidentialDocs', section: 'Clients' },
  { to: '/reservations', label: 'Consultations', icon: Inbox, access: 'reservationsManage', section: 'Clients' },
  { to: '/contacts', label: 'Contacts', icon: Contact, access: 'clientsView', section: 'Clients' },
  { to: '/billing', label: 'Billing', icon: ReceiptText, access: 'billingManage', section: 'Business' },
  { to: '/reports', label: 'Reports', icon: ChartColumnIncreasing, access: 'reportsExport', section: 'Business' },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone, access: 'campaignsManage', section: 'Business' },
  { to: '/archive', label: 'History', icon: History, access: 'historyView', section: 'Business' },
  { to: '/users', label: 'User accounts', icon: ShieldCheck, access: 'userAdmin', section: 'Business' },
];

function Sidebar({ items, close }) {
  const { t } = useLanguage();
  const renderLink = ({ to, label, icon: Icon, badge }) => (
    <NavLink key={to} to={to} onClick={close} className="workspace-nav-link">
      <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
      {t(label)}
      {badge > 0 && <span className="workspace-nav-badge" aria-label={t`${badge} to review`}>{badge}</span>}
    </NavLink>
  );
  const sections = [...new Set(items.map(({ section }) => section))];

  return (
    <>
      <div className="workspace-brand">
        <Link to="/overview" onClick={close}>
          <img src="/logo-white.png" alt="" />
          <span>Shalom<span className="workspace-brand-caption">Solution CRM</span></span>
        </Link>
        <button type="button" className="lg:hidden rounded-md p-2 hover:bg-white/10" aria-label={t("Close navigation")} onClick={close}><X size={18} /></button>
      </div>
      <nav className="workspace-nav" aria-label={t("Workspace navigation")}>
        {sections.map((section) => (
          <Fragment key={section}>
            <p>{t(section)}</p>
            {items.filter((item) => item.section === section).map(renderLink)}
          </Fragment>
        ))}
      </nav>
    </>
  );
}

const recordLink = (path, id) => `${path}?record=${encodeURIComponent(id)}`;
const TELEGRAM_TABS = [
  { to: '/overview', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: CalendarCheck, access: 'tasksManage' },
  { to: '/communications', label: 'Messages', icon: MessagesSquare, access: 'internalChat' },
  { to: '/clients', label: 'Clients', icon: UsersRound, access: 'clientsView' },
];
const result = (type, title, detail, to, original = '') => ({ type, title, detail, to, original });

export function WorkspaceLayout({ children }) {
  const { t, formatDate } = useLanguage();
  const crm = useCrm();
  const { activeUser, activeRole, signOut, toasts, dismissToast } = crm;
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState('');
  const searchInput = useRef(null);
  const headerRef = useRef(null);
  const menuButton = useRef(null);
  const drawer = useRef(null);

  // Billing shows how many clients have completed services to bill, plus any drafts to review.
  const readyToBill = Object.values(crm.unbilledServices.reduce((groups, service) => {
    const group = groups[service.clientId] ||= { clientId: service.clientId, clientName: service.clientName, count: 0, cents: 0 };
    group.count += 1;
    group.cents += Math.round(service.fee * 100);
    return groups;
  }, {}));
  const items = navigation
    .filter(({ access }) => !access || activeRole?.permissions[access])
    .map((item) => (item.to === '/billing' ? { ...item, badge: readyToBill.length + crm.draftInvoices.length }
      : item.to === '/communications' ? { ...item, badge: crm.telegramUnread.length } : item));

  useEffect(() => {
    const closeOutside = (event) => {
      if (!headerRef.current?.contains(event.target)) setPanel('');
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setPanel('');
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const dialog = drawer.current;
    dialog.showModal();
    return () => dialog.close();
  }, [drawerOpen]);

  // A new page opens at the top (a link to a #section keeps its place), before it is drawn.
  useLayoutEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.hash, location.pathname]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    menuButton.current?.focus();
  };

  const query = search.trim().toLowerCase();
  const results = query ? [
    ...crm.clients.map((item) => result('Client', item.companyName, `${item.code} · ${item.contactPerson}`, `/clients/${item.id}`)),
    ...crm.engagements.map((item) => result('Service', t(item.serviceName), item.clientName, `/services?progress=${encodeURIComponent(item.id)}`, item.serviceName)),
    ...crm.documents.map((item) => result('Document', item.documentName, item.clientName, recordLink('/documents', item.id))),
    ...crm.tasks.map((item) => result('Task', item.title, item.clientName, recordLink('/tasks', item.id))),
    ...crm.communications.map((item) => result('Note', item.summary, item.clientName, recordLink('/communications', item.id))),
    ...crm.invoices.map((item) => result('Invoice', item.id, item.clientName, recordLink('/billing', item.id))),
  ].filter((item) => `${item.title} ${item.detail} ${item.original}`.toLowerCase().includes(query)).slice(0, 8) : [];

  // New messages to the Telegram bot. The server leaves them out for people who switched these off in Settings.
  const messageAlerts = crm.telegramUnread
    .map((item) => result('Telegram', item.name, [t`${item.count} new messages`, item.company || t(item.who === 'staff' ? item.role : 'Not linked')].filter(Boolean).join(' · '),
      `/communications?view=telegram&chat=${item.id}`));
  const newestMessage = crm.telegramUnread[0];
  const announceMessage = useEffectEvent(() => {
    if (newestMessage && !(location.pathname === '/communications' && new URLSearchParams(location.search).get('chat') === newestMessage.id)) {
      crm.notify(t`New Telegram message from ${newestMessage.name}`, 'info');
    }
  });
  // A pop-up for one that arrives while the CRM is open. What was already waiting is only in the bell.
  const lastAnnounced = useRef(null);
  useEffect(() => {
    const at = newestMessage?.at || '';
    if (lastAnnounced.current !== null && at > lastAnnounced.current) announceMessage();
    if (lastAnnounced.current === null || at > lastAnnounced.current) lastAnnounced.current = at;
  }, [newestMessage?.at]);

  const taskAlerts = crm.tasks
    .filter((task) => task.assignee === activeUser.name && task.status !== 'Completed' && (
      task.reminderSentAt || (dateKey(task.dueFullDate) && dateKey(task.dueFullDate) <= todayKey(3))
    ))
    .map((task) => result('Task', task.title, t`Due ${formatDate(task.dueFullDate)}`, recordLink('/tasks', task.id)));
  const followUpAlerts = crm.communications
    .filter((item) => item.employee === activeUser.name && item.reminderEnabled && item.statusType !== 'completed'
      && dateKey(item.followUpFullDate) && dateKey(item.followUpFullDate) <= todayKey(3))
    .map((item) => result('Follow-up', item.calendarTask || item.summary, formatDate(item.followUpFullDate), recordLink('/communications', item.id)));
  const requestAlerts = (crm.serviceRequests || [])
    .filter((item) => item.status === 'Pending')
    .map((item) => result('Service request', t(item.serviceName), item.clientName, `/services?serviceRequest=${encodeURIComponent(item.id)}`));
  const profileAlerts = crm.profileRequests
    .map((item) => result('Company update', item.clientName, t('Asked to change company details'), `/clients/${encodeURIComponent(item.clientId)}`));
  const draftAlerts = crm.draftInvoices
    .map((item) => result('Draft bill', item.clientName, item.taskTitle ? t`Task completed: ${item.taskTitle}` : t(item.serviceName), `/billing?draft=${encodeURIComponent(item.id)}`));
  const billAlerts = readyToBill.map((group) => result('Ready to bill', group.clientName,
    t`${group.count} finished services · ${formatMoney(group.cents / 100)}`, `/billing?bill=${encodeURIComponent(group.clientId)}`));
  const reminders = [...messageAlerts, ...billAlerts, ...draftAlerts, ...requestAlerts, ...profileAlerts, ...taskAlerts, ...followUpAlerts];

  const openResult = (item) => {
    setPanel('');
    setSearch('');
    navigate(item.to);
  };

  const listResult = (item) => (
    <button type="button" key={item.to} className="workspace-result" onClick={() => openResult(item)}>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{item.title}</span>
        <span className="block truncate text-xs text-muted">{item.detail}</span>
      </span>
      <span className="workspace-result-type">{t(item.type)}</span>
    </button>
  );

  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#workspace-main">{t("Skip to content")}</a>
      <aside className="workspace-sidebar hidden lg:flex"><Sidebar items={items} /></aside>
      {drawerOpen && (
        <dialog ref={drawer} className="workspace-drawer lg:hidden" aria-label={t("Navigation")} onCancel={(event) => {
          event.preventDefault();
          closeDrawer();
        }} onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}>
          <div className="workspace-sidebar"><Sidebar items={items} close={closeDrawer} /></div>
        </dialog>
      )}
      <div className="min-w-0 flex-1">
        <header className="workspace-toolbar" ref={headerRef}>
          <div className="flex min-w-0 flex-1 items-center gap-3 lg:gap-6">
            <button ref={menuButton} type="button" className="toolbar-button workspace-mobile-toggle" aria-label={t("Open navigation")} onClick={() => setDrawerOpen(true)}><Menu size={20} /></button>
            <form className="workspace-search" role="search" onSubmit={(event) => {
              event.preventDefault();
              if (results[0]) openResult(results[0]);
            }}>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input ref={searchInput} className="search-clearable" type="search" value={search} onKeyDown={(event) => {
                if (event.key === 'Escape' && search) { event.preventDefault(); event.stopPropagation(); setSearch(''); }
              }} onFocus={() => setPanel('search')} onChange={(event) => {
                setSearch(event.target.value);
                setPanel('search');
              }} placeholder={t("Search clients, tasks, invoices…")} aria-label={t("Search")} />
              {search && <button type="button" aria-label={t('Clear search')} title={t('Clear search')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-tint-strong"
                onClick={() => { setSearch(''); searchInput.current?.focus(); }}><X size={16} aria-hidden="true" /></button>}
              {panel === 'search' && query && (
                <div className="workspace-popover search-results">
                  {results.length ? results.map(listResult) : <p className="p-3 text-sm text-muted">{t("No matching records.")}</p>}
                </div>
              )}
            </form>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            <time className="hidden xl:block text-sm text-muted" dateTime={todayKey()}>{formatDate(todayKey(), true, dateLabel())}</time>
            <QuickPreferences />
            <div className="relative">
              <button type="button" className="toolbar-button relative" aria-label={t`Reminders (${reminders.length})`} aria-expanded={panel === 'reminders'} onClick={() => setPanel(panel === 'reminders' ? '' : 'reminders')}>
                <Bell size={19} />
                {reminders.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-surface bg-danger-solid" />}
              </button>
              {panel === 'reminders' && (
                <div className="workspace-popover right-0 w-[min(20rem,80vw)]">
                  <p className="px-3 pb-2 pt-2 text-sm font-semibold">{t("Reminders")}</p>
                  {reminders.length ? reminders.map(listResult) : <p className="p-3 text-sm text-muted">{t("You’re up to date.")}</p>}
                </div>
              )}
            </div>
            <div className="relative">
              <button type="button" className="flex items-center gap-2 rounded-lg p-1 hover:bg-tint" aria-expanded={panel === 'account'} aria-label={t("Account menu")} onClick={() => setPanel(panel === 'account' ? '' : 'account')}>
                <AvatarMonogram initials={activeUser.initials} src={activeUser.settings.profilePhoto} size="circle" />
                <span className="hidden sm:block max-w-36 truncate text-left leading-tight">
                  <span className="block truncate text-sm font-semibold">{activeUser.settings.displayName}</span>
                  <span className="block text-xs text-muted">{t(activeUser.role)}</span>
                </span>
                <ChevronDown size={14} className="hidden sm:block text-muted" />
              </button>
              {panel === 'account' && (
                <div className="workspace-popover right-0 w-56">
                  <p className="truncate px-3 pt-2 font-semibold text-sm">{activeUser.settings.displayName}</p>
                  <p className="truncate px-3 pb-3 text-xs text-muted">{activeUser.email}</p>
                  <Link to="/settings" className="workspace-result justify-start!" onClick={() => setPanel('')}><Settings size={16} /> {t("Settings")}</Link>
                  <button type="button" className="workspace-result justify-start!" onClick={async () => {
                    setPanel('');
                    await signOut();
                  }}><LogOut size={16} /> {t("Sign out")}</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <ConnectionNotice />
        <TwoStepAlert />

        <main id="workspace-main" className="workspace-main" tabIndex={-1}>
          {children}
        </main>
      </div>

      <TelegramTabBar items={TELEGRAM_TABS.filter(({ access }) => !access || activeRole?.permissions[access])} />
      <div className="workspace-toasts fixed bottom-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        <UploadProgress />
        {toasts.map((toast) => {
          const Icon = toast.tone === 'error' ? CircleAlert : toast.tone === 'info' ? Info : CheckCircle2;
          return (
            <div key={toast.id} className={`toast flex items-center gap-3 rounded-xl border border-white/10 bg-inverse px-4 py-3 text-sm text-white shadow-lg ${toast.leaving ? 'toast-leave' : ''}`}>
              <Icon size={18} className={toast.tone === 'error' ? 'shrink-0 text-inverse-danger' : 'shrink-0 text-inverse-success'} />
              <span className="flex-1">{t(toast.message)}</span>
              <button type="button" onClick={() => dismissToast(toast.id)} aria-label={t("Dismiss message")} className="p-1 text-white/70 hover:text-white"><X size={16} /></button>
            </div>
          );
        })}
      </div>
      <CrmModals />
    </div>
  );
}
