import { lazy, Suspense } from 'react';
import { useLanguage } from './locales/language';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { useCrm } from './context/CrmContext';
import { PortalLayout } from './components/layout/PortalLayout';
import { WorkspaceLayout } from './components/layout/WorkspaceLayout';
import AccessPage from './pages/AccessPage';
import ServiceUnavailablePage from './pages/ServiceUnavailablePage';
import { isTelegramApp } from './lib/telegramWebApp';

// Pages load when first opened, so sign-in and the client portal do not download the staff workspace.
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const ClientsPage = lazy(() => import('./pages/ClientsPage'));
const ClientDetailPage = lazy(() => import('./pages/ClientDetailPage'));
const ServicesPage = lazy(() => import('./pages/ServicesPage'));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage'));
const TasksPage = lazy(() => import('./pages/TasksPage'));
const CommunicationsPage = lazy(() => import('./pages/CommunicationsPage'));
const BillingPage = lazy(() => import('./pages/BillingPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const UsersAccessPage = lazy(() => import('./pages/UsersAccessPage'));
const FilesPage = lazy(() => import('./pages/FilesPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ArchivePage = lazy(() => import('./pages/ArchivePage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const CampaignsPage = lazy(() => import('./pages/CampaignsPage'));
const ContactsPage = lazy(() => import('./pages/ContactsPage'));
const ReservationsPage = lazy(() => import('./pages/ReservationsPage'));
const TelegramMiniApp = lazy(() => import('./pages/TelegramMiniApp'));
const SharedReceiptPage = lazy(() => import('./pages/SharedReceiptPage'));
const PortalCalendarPage = lazy(() => import('./pages/portal/PortalCalendarPage'));
const PortalChatPage = lazy(() => import('./pages/portal/PortalChatPage'));
const PortalReportsPage = lazy(() => import('./pages/portal/PortalReportsPage'));
const PortalInvoicesPage = lazy(() => import('./pages/portal/PortalInvoicesPage'));
const PortalOverviewPage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalOverviewPage }) => ({ default: PortalOverviewPage })));
const PortalServicePage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalServicePage }) => ({ default: PortalServicePage })));
const PortalDocumentsPage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalDocumentsPage }) => ({ default: PortalDocumentsPage })));
const PortalServicesPage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalServicesPage }) => ({ default: PortalServicesPage })));
const PortalFilesPage = lazy(() => import('./pages/portal/PortalFilesPage').then(({ PortalFilesPage }) => ({ default: PortalFilesPage })));
const PortalArchivePage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalArchivePage }) => ({ default: PortalArchivePage })));

function Workspace({ portal = false }) {
  const { t } = useLanguage();
  const { activeUser, connection, refresh } = useCrm();
  const location = useLocation();

  if (!activeUser && connection === 'loading') {
    return <main className="workspace-message" role="status">{t("Opening your workspace…")}</main>;
  }
  // The 503 page is for sessions not signed in yet; a signed-in one keeps its workspace (see ConnectionNotice).
  if (!activeUser && connection === 'unavailable') return <ServiceUnavailablePage onRetry={refresh} />;
  if (!activeUser) return <Navigate to={isTelegramApp() ? '/tg' : '/login'} state={{ from: location.pathname + location.search + location.hash }} replace />;
  const customer = Boolean(activeUser.permissions?.portalAccess);
  if (!customer && !activeUser.permissions?.clientsView) return <Access permission="clientsView" />;
  if (customer !== portal) return <Navigate to={customer ? '/portal' : '/overview'} replace />;
  const Layout = portal ? PortalLayout : WorkspaceLayout;
  return (
    <Layout>
      <Suspense fallback={<div className="workspace-message" role="status">{t('Opening your workspace…')}</div>}>
        <Outlet />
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
      <h1 className="text-xl font-bold">{t("Access restricted")}</h1>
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
      <Route path="/receipt/:token" element={<Suspense fallback={null}><SharedReceiptPage /></Suspense>} />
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
