import { useEffect, useRef, useState } from 'react';
import { Archive, BriefcaseBusiness, CalendarDays, ChartColumnIncreasing, CircleAlert, LayoutDashboard, LogOut, Menu, MessagesSquare, Settings, X } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { AvatarMonogram } from '../ui/Primitives';

const navigation = [
  { to: '/portal', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/portal/services', label: 'Services', icon: BriefcaseBusiness },
  { to: '/portal/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/portal/messages', label: 'Messages', icon: MessagesSquare },
  { to: '/portal/reports', label: 'Reports', icon: ChartColumnIncreasing },
  { to: '/portal/archive', label: 'Archive', icon: Archive },
  { to: '/portal/settings', label: 'Settings', icon: Settings },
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
  const menuButton = useRef(null);
  const drawer = useRef(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const dialog = drawer.current;
    dialog.showModal();
    return () => dialog.close();
  }, [drawerOpen]);

  useEffect(() => {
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
            <Link to="/portal" className="truncate text-sm font-semibold text-[#372A43]">{clients[0]?.companyName || t('Client portal')}</Link>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <div className="hidden items-center gap-2 sm:flex">
              <AvatarMonogram initials={activeUser.initials} size="circle" />
              <div className="hidden lg:block">
                <p className="max-w-40 truncate text-sm font-semibold">{activeUser.settings.displayName}</p>
                <p className="max-w-40 truncate text-xs text-[#665D74]">{activeUser.email}</p>
              </div>
            </div>
            <button type="button" className="toolbar-button disabled:opacity-50" aria-label={t('Sign out')} title={t('Sign out')} onClick={signOut} disabled={saving}><LogOut size={18} /></button>
          </div>
        </header>
        <main id="workspace-main" className="workspace-main" tabIndex={-1}>{children}</main>
      </div>
      <div className="fixed bottom-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className="flex items-center gap-3 rounded-xl bg-[#261B30] px-4 py-3 text-sm text-white shadow-lg">
            {toast.tone === 'error' && <CircleAlert size={18} className="shrink-0 text-rose-300" aria-hidden="true" />}
            <span className="flex-1">{t(toast.message)}</span>
            <button type="button" onClick={() => dismissToast(toast.id)} aria-label={t('Dismiss message')} className="p-1 text-white/70 hover:text-white"><X size={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
