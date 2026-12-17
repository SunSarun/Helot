import { useLanguage } from '../../locales/language';
import { LanguageSelect } from '../../locales/LanguageSelect';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import {
  Bell, BriefcaseBusiness, CalendarCheck, ChartColumnIncreasing, CheckCircle2,
  ChevronDown, ChevronRight, CircleAlert, FileStack, Info, LayoutDashboard,
  LogOut, Menu, MessagesSquare, ReceiptText, Search, ShieldCheck, UsersRound, X,
} from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { dateKey, dateLabel, todayKey } from '../../lib/dates';
import { AvatarMonogram } from '../ui/Primitives';
import { CrmModals } from '../modals/CrmModals';

const navigation = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/clients', label: 'Clients', icon: UsersRound },
  { to: '/services', label: 'Services', icon: BriefcaseBusiness, access: 'servicesManage' },
  { to: '/documents', label: 'Documents', icon: FileStack, access: 'confidentialDocs' },
  { to: '/tasks', label: 'Tasks & Deadlines', icon: CalendarCheck, access: 'tasksManage' },
  { to: '/communications', label: 'Communications', icon: MessagesSquare, access: 'tasksManage' },
  { to: '/billing', label: 'Billing & Invoices', icon: ReceiptText, access: 'billingManage' },
  { to: '/reports', label: 'Reports', icon: ChartColumnIncreasing, access: 'reportsExport' },
  { to: '/users', label: 'Users & Access', icon: ShieldCheck, access: 'userAdmin' },
];

function Sidebar({ items, close }) {
  const { t } = useLanguage();
  const renderLink = ({ to, label, icon: Icon }) => (
    <NavLink key={to} to={to} onClick={close} className="workspace-nav-link">
      <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
      {t(label)}
    </NavLink>
  );
  const administration = items.find(({ to }) => to === '/users');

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
        <p>{t("Workspace")}</p>
        {items.filter(({ to }) => to !== '/users').map(renderLink)}
        {administration && <><p>{t("Administration")}</p>{renderLink(administration)}</>}
      </nav>
      <div className="workspace-footer">
        <div className="h-8 w-8 rounded-lg bg-white/10 grid place-items-center"><BriefcaseBusiness size={16} /></div>
        <span>Shalom Solution<span>{t("CRM Workspace")}</span></span>
      </div>
    </>
  );
}

const recordLink = (path, id) => `${path}?record=${encodeURIComponent(id)}`;
const result = (type, title, detail, to, original = '') => ({ type, title, detail, to, original });

export function WorkspaceLayout({ children }) {
  const { t, formatDate } = useLanguage();
  const crm = useCrm();
  const { activeUser, activeRole, connection, refresh, signOut, toasts, dismissToast } = crm;
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState('');
  const headerRef = useRef(null);
  const menuButton = useRef(null);
  const drawer = useRef(null);

  const items = navigation.filter(({ access }) => !access || activeRole?.permissions[access]);
  const current = items.find(({ to }) => location.pathname === to || location.pathname.startsWith(`${to}/`));
  const client = crm.clients.find(({ id }) => location.pathname === `/clients/${id}`);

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

  const closeDrawer = () => {
    setDrawerOpen(false);
    menuButton.current?.focus();
  };

  const query = search.trim().toLowerCase();
  const results = query ? [
    ...crm.clients.map((item) => result('Client', item.companyName, `${item.code} · ${item.contactPerson}`, `/clients/${item.id}`)),
    ...crm.engagements.map((item) => result('Service', t(item.serviceName), item.clientName, recordLink('/services', item.id), item.serviceName)),
    ...crm.documents.map((item) => result('Document', item.documentName, item.clientName, recordLink('/documents', item.id))),
    ...crm.tasks.map((item) => result('Task', item.title, item.clientName, recordLink('/tasks', item.id))),
    ...crm.communications.map((item) => result('Interaction', item.summary, item.clientName, recordLink('/communications', item.id))),
    ...crm.invoices.map((item) => result('Invoice', item.id, item.clientName, recordLink('/billing', item.id))),
  ].filter((item) => `${item.title} ${item.detail} ${item.original}`.toLowerCase().includes(query)).slice(0, 8) : [];

  const taskAlerts = crm.tasks
    .filter((task) => task.assignee === activeUser.name && task.status !== 'Completed' && (
      task.reminderSentAt || (dateKey(task.dueFullDate) && dateKey(task.dueFullDate) <= todayKey(3))
    ))
    .map((task) => result('Task', task.title, t`Due ${formatDate(task.dueFullDate)}`, recordLink('/tasks', task.id)));
  const followUpAlerts = crm.communications
    .filter((item) => item.employee === activeUser.name && item.reminderEnabled && item.statusType !== 'completed'
      && dateKey(item.followUpFullDate) && dateKey(item.followUpFullDate) <= todayKey(3))
    .map((item) => result('Follow-up', item.calendarTask || item.summary, formatDate(item.followUpFullDate), recordLink('/communications', item.id)));
  const reminders = [...taskAlerts, ...followUpAlerts];

  const openResult = (item) => {
    setPanel('');
    setSearch('');
    navigate(item.to);
  };

  const listResult = (item) => (
    <button type="button" key={item.to} className="workspace-result" onClick={() => openResult(item)}>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{item.title}</span>
        <span className="block truncate text-xs text-[#665D74]">{item.detail}</span>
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
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#665D74]" aria-hidden="true" />
              <input type="search" value={search} onFocus={() => setPanel('search')} onChange={(event) => {
                setSearch(event.target.value);
                setPanel('search');
              }} placeholder={t("Search workspace")} aria-label={t("Search workspace")} />
              {panel === 'search' && query && (
                <div className="workspace-popover search-results">
                  {results.length ? results.map(listResult) : <p className="p-3 text-sm text-[#665D74]">{t("No matching records.")}</p>}
                </div>
              )}
            </form>
            <nav className="hidden xl:flex min-w-0 items-center gap-2 text-sm text-[#665D74]" aria-label={t("Breadcrumb")}>
              <Link to="/overview" className="hover:text-plum-900">{t("Workspace")}</Link>
              <ChevronRight size={13} className="shrink-0" aria-hidden="true" />
              {client && <><Link to="/clients" className="hover:text-plum-900">{t("Clients")}</Link><ChevronRight size={13} className="shrink-0" aria-hidden="true" /></>}
              <span className="truncate font-medium text-[#292135]" aria-current="page">{client?.companyName || t(current?.label || "Overview")}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <time className="hidden md:block text-sm text-[#665D74]" dateTime={todayKey()}>{formatDate(todayKey(), true, dateLabel())}</time>
            <LanguageSelect />
            <div className="relative">
              <button type="button" className="toolbar-button relative" aria-label={t`Reminders (${reminders.length})`} aria-expanded={panel === 'reminders'} onClick={() => setPanel(panel === 'reminders' ? '' : 'reminders')}>
                <Bell size={19} />
                {reminders.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-white bg-[#A42843]" />}
              </button>
              {panel === 'reminders' && (
                <div className="workspace-popover right-0 w-[min(20rem,80vw)]">
                  <p className="px-3 pb-2 pt-2 text-sm font-semibold">{t("Reminders")}</p>
                  {reminders.length ? reminders.map(listResult) : <p className="p-3 text-sm text-[#665D74]">{t("You’re up to date.")}</p>}
                </div>
              )}
            </div>
            <div className="relative">
              <button type="button" className="flex items-center gap-2 rounded-lg p-1 hover:bg-[#F3EFF7]" aria-expanded={panel === 'account'} aria-label={t("Account menu")} onClick={() => setPanel(panel === 'account' ? '' : 'account')}>
                <AvatarMonogram initials={activeUser.initials} size="circle" />
                <span className="hidden sm:block text-left leading-tight">
                  <span className="block text-sm font-semibold">{activeUser.name}</span>
                  <span className="block text-xs text-[#665D74]">{t(activeUser.role)}</span>
                </span>
                <ChevronDown size={14} className="hidden sm:block text-[#665D74]" />
              </button>
              {panel === 'account' && (
                <div className="workspace-popover right-0 w-56">
                  <p className="truncate px-3 pt-2 font-semibold text-sm">{activeUser.name}</p>
                  <p className="truncate px-3 pb-3 text-xs text-[#665D74]">{activeUser.email}</p>
                  <button type="button" className="workspace-result justify-start!" onClick={async () => {
                    setPanel('');
                    await signOut();
                  }}><LogOut size={16} /> {t("Sign out")}</button>
                </div>
              )}
            </div>
          </div>
        </header>

        {connection === 'unavailable' && (
          <div className="flex items-center justify-between gap-4 bg-[#FBF0DC] px-5 py-2 text-sm text-[#76480D]" role="status">
            {t("The workspace connection was interrupted.")}
            <button type="button" className="shrink-0 font-semibold underline" onClick={refresh}>{t("Retry")}</button>
          </div>
        )}
        <main id="workspace-main" className="workspace-main" tabIndex={-1}>
          <Fragment key={location.pathname + location.search}>{children}</Fragment>
        </main>
      </div>

      <div className="fixed bottom-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => {
          const Icon = toast.tone === 'error' ? CircleAlert : toast.tone === 'info' ? Info : CheckCircle2;
          return (
            <div key={toast.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#261B30] px-4 py-3 text-sm text-white shadow-lg">
              <Icon size={18} className={toast.tone === 'error' ? 'shrink-0 text-rose-300' : 'shrink-0 text-emerald-300'} />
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
