import { lazy, Suspense, useEffect, useState } from 'react';
import { useLanguage } from './locales/language';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router';
import { useCrm } from './context/CrmContext';
import { PortalLayout } from './components/layout/PortalLayout';
import { WorkspaceLayout } from './components/layout/WorkspaceLayout';
import AccessPage from './pages/AccessPage';
import ServiceUnavailablePage from './pages/ServiceUnavailablePage';
import { isTelegramApp } from './lib/telegramWebApp';

// Each page's code loads when the page is first opened, or earlier, in idle time, once its workspace is on
// screen (usePreloadedPages), so moving between pages does not wait for a download. Sign-in and the client
// portal still never download the staff workspace.
const staffPages = [];
const portalPages = [];
function page(load, ...lists) {
  lists.forEach((list) => list.push(load));
  return lazy(load);
}
const OverviewPage = page(() => import('./pages/OverviewPage'), staffPages);
const ClientsPage = page(() => import('./pages/ClientsPage'), staffPages);
const ClientDetailPage = page(() => import('./pages/ClientDetailPage'), staffPages);
const ServicesPage = page(() => import('./pages/ServicesPage'), staffPages);
const DocumentsPage = page(() => import('./pages/DocumentsPage'), staffPages);
const TasksPage = page(() => import('./pages/TasksPage'), staffPages);
const CommunicationsPage = page(() => import('./pages/CommunicationsPage'), staffPages);
const BillingPage = page(() => import('./pages/BillingPage'), staffPages);
const ReportsPage = page(() => import('./pages/ReportsPage'), staffPages);
const UsersAccessPage = page(() => import('./pages/UsersAccessPage'), staffPages);
const FilesPage = page(() => import('./pages/FilesPage'), staffPages);
const SettingsPage = page(() => import('./pages/SettingsPage'), staffPages, portalPages);
const ArchivePage = page(() => import('./pages/ArchivePage'), staffPages);
const CalendarPage = page(() => import('./pages/CalendarPage'), staffPages);
const CampaignsPage = page(() => import('./pages/CampaignsPage'), staffPages);
const ContactsPage = page(() => import('./pages/ContactsPage'), staffPages);
const ReservationsPage = page(() => import('./pages/ReservationsPage'), staffPages);
const TelegramMiniApp = lazy(() => import('./pages/TelegramMiniApp'));
const SharedDocumentPage = lazy(() => import('./pages/SharedDocumentPage'));
const PortalCalendarPage = page(() => import('./pages/portal/PortalCalendarPage'), portalPages);
const PortalChatPage = page(() => import('./pages/portal/PortalChatPage'), portalPages);
const PortalReportsPage = page(() => import('./pages/portal/PortalReportsPage'), portalPages);
const PortalInvoicesPage = page(() => import('./pages/portal/PortalInvoicesPage'), portalPages);
const PortalOverviewPage = page(() => import('./pages/portal/PortalRecords').then(({ PortalOverviewPage }) => ({ default: PortalOverviewPage })), portalPages);
const PortalServicePage = page(() => import('./pages/portal/PortalRecords').then(({ PortalServicePage }) => ({ default: PortalServicePage })), portalPages);
const PortalDocumentsPage = page(() => import('./pages/portal/PortalRecords').then(({ PortalDocumentsPage }) => ({ default: PortalDocumentsPage })), portalPages);
const PortalServicesPage = page(() => import('./pages/portal/PortalRecords').then(({ PortalServicesPage }) => ({ default: PortalServicesPage })), portalPages);
const PortalFilesPage = page(() => import('./pages/portal/PortalFilesPage').then(({ PortalFilesPage }) => ({ default: PortalFilesPage })), portalPages);
const PortalArchivePage = page(() => import('./pages/portal/PortalRecords').then(({ PortalArchivePage }) => ({ default: PortalArchivePage })), portalPages);

// Once a workspace is on screen, its other pages download in idle time.
function usePreloadedPages(pages) {
  useEffect(() => {
    if (!pages) return;
    const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 1500));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    const id = idle(() => pages.forEach((load) => load().catch(() => { /* It loads again when opened. */ })));
    return () => cancel(id);
  }, [pages]);
}

// When the page on screen starts afresh. Another path always does. In the staff workspace a link that brings a
// new query string does too, because several pages read it only when they open (?record=, ?progress=, ?tab=).
// Two changes keep the page as it is: a replace, where a page tidies its own address or a filter writes to it,
// and the parameters a page follows by itself: the messenger's tabs and conversations, and Files' places and
// folders. Starting those pages afresh would blank and redraw the whole page on every tab or folder click.
const FOLLOWED_PARAMS = {
  '/communications': ['view', 'thread', 'chat', 'tab', 'client'],
  '/files': ['place', 'folder'],
};
function pageQuery({ pathname, search }) {
  const followed = FOLLOWED_PARAMS[pathname];
  if (!followed) return search;
  const params = new URLSearchParams(search);
  followed.forEach((name) => params.delete(name));
  return params.toString();
}
function usePageKey(portal) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const [page, setPage] = useState({ location, fresh: 0 });
  if (page.location !== location) {
    const restart = !portal && navigationType !== 'REPLACE' && location.pathname === page.location.pathname
      && pageQuery(location) !== pageQuery(page.location);
    setPage({ location, fresh: page.fresh + (restart ? 1 : 0) });
  }
  return `${location.pathname}#${page.fresh}`;
}

function Workspace({ portal = false }) {
  const { t } = useLanguage();
  const { activeUser, connection, refresh } = useCrm();
  const location = useLocation();
  const pageKey = usePageKey(portal);
  const customer = Boolean(activeUser?.permissions?.portalAccess);
  usePreloadedPages(activeUser && customer === portal ? (portal ? portalPages : staffPages) : null);

  if (!activeUser && connection === 'loading') {
    return <main className="workspace-message" role="status">{t("Opening your workspace…")}</main>;
  }
  // The 503 page is for sessions not signed in yet; a signed-in one keeps its workspace (see ConnectionNotice).
  if (!activeUser && connection === 'unavailable') return <ServiceUnavailablePage onRetry={refresh} />;
  if (!activeUser) return <Navigate to={isTelegramApp() ? '/tg' : '/login'} state={{ from: location.pathname + location.search + location.hash }} replace />;
  if (!customer && !activeUser.permissions?.clientsView) return <Access permission="clientsView" />;
  if (customer !== portal) return <Navigate to={customer ? '/portal' : '/overview'} replace />;
  const Layout = portal ? PortalLayout : WorkspaceLayout;
  return (
    <Layout>
      <Suspense fallback={<div className="workspace-message" role="status">{t('Opening your workspace…')}</div>}>
        {/* Navigation runs as a transition: the page on screen stays until the next one is ready. Then it goes at
            once and the new page fades in (.page-enter in index.css), so two pages never show through each other. */}
        <div key={pageKey} className="page-enter">
          <Outlet />
        </div>
      </Suspense>
    </Layout>
  );
}

function Access({ permission, children }) {
  const { t } = useLanguage();
  const { activeRole } = useCrm();
  if (activeRole?.permissions[permission]) return children;
  return (
    <section className="workspace-message">
      <h1 className="text-xl font-semibold">{t("Access restricted")}</h1>
      <p>{t("Your role does not have access to this area.")}</p>
    </section>
  );
}

export default function App() {
  const { activeUser, backendStatus, checkBackend } = useCrm();
  if (backendStatus === 'offline' && !activeUser) return <ServiceUnavailablePage onRetry={checkBackend} />;

  return (
    <Routes>
      <Route path="/registration" element={<AccessPage />} />
      <Route path="/login" element={<AccessPage />} />
      <Route path="/tg" element={<Suspense fallback={null}><TelegramMiniApp /></Suspense>} />
      <Route path="/invoice/:token" element={<Suspense fallback={null}><SharedDocumentPage key="invoice" kind="invoice" /></Suspense>} />
      <Route path="/receipt/:token" element={<Suspense fallback={null}><SharedDocumentPage key="receipt" kind="receipt" /></Suspense>} />
      <Route path="/file/:token" element={<Suspense fallback={null}><SharedDocumentPage key="file" kind="file" /></Suspense>} />
      <Route element={<Workspace portal />}>
        <Route path="portal" element={<PortalOverviewPage />} />
        <Route path="portal/services" element={<PortalServicesPage />} />
        <Route path="portal/services/:id" element={<PortalServicePage />} />
        <Route path="portal/calendar" element={<PortalCalendarPage />} />
        <Route path="portal/documents" element={<PortalDocumentsPage />} />
        <Route path="portal/settings" element={<SettingsPage />} />
        <Route path="portal/messages" element={<PortalChatPage />} />
        <Route path="portal/files" element={<PortalFilesPage />} />
        <Route path="portal/reports" element={<PortalReportsPage />} />
        <Route path="portal/invoices" element={<PortalInvoicesPage />} />
        <Route path="portal/archive" element={<PortalArchivePage />} />
        <Route path="portal/*" element={<Navigate to="/portal" replace />} />
      </Route>
      <Route element={<Workspace />}>
        <Route index element={<Navigate to="/overview" replace />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="overview" element={<OverviewPage />} />
        <Route path="clients" element={<Access permission="clientsView"><ClientsPage /></Access>} />
        <Route path="clients/:id" element={<Access permission="clientsView"><ClientDetailPage /></Access>} />
        <Route path="services" element={<Access permission="servicesManage"><ServicesPage /></Access>} />
        <Route path="documents" element={<Access permission="confidentialDocs"><DocumentsPage /></Access>} />
        <Route path="tasks" element={<Access permission="tasksManage"><TasksPage /></Access>} />
        <Route path="files" element={<FilesPage />} />
        <Route path="calendar" element={<Access permission="clientsView"><CalendarPage /></Access>} />
        <Route path="communications" element={<Access permission="internalChat"><CommunicationsPage /></Access>} />
        <Route path="contacts" element={<Access permission="clientsView"><ContactsPage /></Access>} />
        <Route path="campaigns" element={<Access permission="campaignsManage"><CampaignsPage /></Access>} />
        <Route path="reservations" element={<Access permission="reservationsManage"><ReservationsPage /></Access>} />
        <Route path="archive" element={<Access permission="historyView"><ArchivePage /></Access>} />
        <Route path="billing" element={<Access permission="billingManage"><BillingPage /></Access>} />
        <Route path="reports" element={<Access permission="reportsExport"><ReportsPage /></Access>} />
        <Route path="users" element={<Access permission="userAdmin"><UsersAccessPage /></Access>} />
        <Route path="dashboard/*" element={<Navigate to="/overview" replace />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Route>
    </Routes>
  );
}
