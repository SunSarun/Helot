import QuickPreferences from './QuickPreferences';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BriefcaseBusiness, CalendarDays, ChevronDown, CircleAlert, FileText, FileUp, FolderOpen, LayoutDashboard, LogOut, Menu, MessagesSquare, ReceiptText, Settings, X } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';
import { UploadProgress } from '../ui/UploadProgress';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { AvatarMonogram } from '../ui/Primitives';
import { initialsOf } from '../../lib/avatars';
import { TelegramTabBar } from './TelegramTabBar';
import { ConnectionNotice } from './ConnectionNotice';
import { TwoStepAlert } from './TwoStepAlert';

const telegramTabs = [
  { to: '/portal', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/portal/services', label: 'Services', icon: BriefcaseBusiness },
  { to: '/portal/documents', label: 'Documents', icon: FileUp },
  { to: '/portal/messages', label: 'Messages', icon: MessagesSquare },
];

// Most used first. Settings and Sign out are in the account menu at the top right.
const navigation = [
  { to: '/portal', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/portal/services', label: 'Services', icon: BriefcaseBusiness },
  { to: '/portal/documents', label: 'Documents', icon: FileUp },
  { to: '/portal/messages', label: 'Messages', icon: MessagesSquare },
  { to: '/portal/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/portal/invoices', label: 'Invoices', icon: ReceiptText },
  { to: '/portal/reports', label: 'Reports', icon: FileText },
  { to: '/portal/files', label: 'Files', icon: FolderOpen },
];

function PortalNavigation({ onClose }) {
  const { t } = useLanguage();
  return (
    <>
      <div className="workspace-brand">
        <Link to="/portal" onClick={onClose}>
          <img src="/logo-white.png" alt="" />
          <span>Shalom<span className="workspace-brand-caption">{t('Client portal')}</span></span>
        </Link>
        {onClose && <button type="button" className="rounded-md p-2 hover:bg-white/10" aria-label={t('Close navigation')} onClick={onClose}><X size={18} /></button>}
      </div>
      <nav className="workspace-nav" aria-label={t('Workspace navigation')}>
        {navigation.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onClose} className="workspace-nav-link">
            <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
            {t(label)}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export function PortalLayout({ children }) {
  const { t } = useLanguage();
  const { activeUser, clients, signOut, saving, toasts, dismissToast } = useCrm();
  const { pathname, hash } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const menuButton = useRef(null);
  const drawer = useRef(null);
  const account = useRef(null);

  useEffect(() => {
    if (!accountOpen) return;
    const closeOutside = (event) => { if (!account.current?.contains(event.target)) setAccountOpen(false); };
    const closeOnEscape = (event) => { if (event.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [accountOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const dialog = drawer.current;
    dialog.showModal();
    return () => dialog.close();
  }, [drawerOpen]);

  // A new page opens at the top (a link to a #section keeps its place), before it is drawn.
  useLayoutEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [hash, pathname]);

  function closeDrawer() {
    setDrawerOpen(false);
    requestAnimationFrame(() => menuButton.current?.focus());
  }

  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#workspace-main">{t('Skip to content')}</a>
      <aside className="workspace-sidebar hidden lg:flex"><PortalNavigation /></aside>
      {drawerOpen && (
        <dialog ref={drawer} className="workspace-drawer lg:hidden" aria-label={t('Navigation')} onCancel={(event) => {
          event.preventDefault();
          closeDrawer();
        }} onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}>
          <div className="workspace-sidebar"><PortalNavigation onClose={closeDrawer} /></div>
        </dialog>
      )}
      <div className="min-w-0 flex-1">
        <header className="workspace-toolbar">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button ref={menuButton} type="button" className="toolbar-button workspace-mobile-toggle" aria-label={t('Open navigation')} aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}><Menu size={20} /></button>
            <Link to="/portal" className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
              {clients[0]?.logo && <AvatarMonogram initials={initialsOf(clients[0].companyName)} src={clients[0].logo} size="sm" />}
              <span className="truncate">{clients[0]?.companyName || t('Client portal')}</span>
            </Link>
          </div>
          <QuickPreferences />
          <div className="relative shrink-0" ref={account}>
            <button type="button" className="flex items-center gap-2 rounded-lg p-1 hover:bg-tint" aria-expanded={accountOpen} aria-label={t('Account menu')} onClick={() => setAccountOpen(!accountOpen)}>
              <AvatarMonogram initials={activeUser.initials} src={activeUser.settings.profilePhoto} size="circle" />
              <span className="hidden sm:block max-w-44 truncate text-left text-sm font-semibold">{activeUser.settings.displayName}</span>
              <ChevronDown size={14} className="hidden sm:block text-muted" aria-hidden="true" />
            </button>
            {accountOpen && (
              <div className="workspace-popover right-0 w-56">
                <p className="truncate px-3 pt-2 text-sm font-semibold">{activeUser.settings.displayName}</p>
                <p className="truncate px-3 pb-3 text-xs text-muted">{activeUser.email}</p>
                <Link to="/portal/settings" className="workspace-result justify-start!" onClick={() => setAccountOpen(false)}><Settings size={16} aria-hidden="true" /> {t('Settings')}</Link>
                <button type="button" className="workspace-result justify-start! disabled:opacity-50" disabled={saving} onClick={async () => {
                  setAccountOpen(false);
                  await signOut();
                }}><LogOut size={16} aria-hidden="true" /> {t('Sign out')}</button>
              </div>
            )}
          </div>
        </header>
        <ConnectionNotice />
        <TwoStepAlert />
        <main id="workspace-main" className="workspace-main" tabIndex={-1}>{children}</main>
      </div>
      <TelegramTabBar items={telegramTabs} />
      <div className="workspace-toasts fixed bottom-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        <UploadProgress />
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast flex items-center gap-3 rounded-xl bg-inverse px-4 py-3 text-sm text-white shadow-lg ${toast.leaving ? 'toast-leave' : ''}`}>
            {toast.tone === 'error' && <CircleAlert size={18} className="shrink-0 text-inverse-danger" aria-hidden="true" />}
            <span className="flex-1">{t(toast.message)}</span>
            <button type="button" onClick={() => dismissToast(toast.id)} aria-label={t('Dismiss message')} className="p-1 text-white/70 hover:text-white"><X size={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
