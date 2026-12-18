import { lazy, Suspense } from 'react';
import { useLanguage } from './locales/language';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { useCrm } from './context/CrmContext';
import { PortalLayout } from './components/layout/PortalLayout';
import { WorkspaceLayout } from './components/layout/WorkspaceLayout';
import OverviewPage from './pages/OverviewPage';
import ClientsPage from './pages/ClientsPage';
import ClientDetailPage from './pages/ClientDetailPage';
import ServicesPage from './pages/ServicesPage';
import DocumentsPage from './pages/DocumentsPage';
import TasksPage from './pages/TasksPage';
import CommunicationsPage from './pages/CommunicationsPage';
import BillingPage from './pages/BillingPage';
import ReportsPage from './pages/ReportsPage';
import UsersAccessPage from './pages/UsersAccessPage';
import AccessPage from './pages/AccessPage';
import ServiceUnavailablePage from './pages/ServiceUnavailablePage';

const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ArchivePage = lazy(() => import('./pages/ArchivePage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const CampaignsPage = lazy(() => import('./pages/CampaignsPage'));
const ContactsPage = lazy(() => import('./pages/ContactsPage'));
const ReservationsPage = lazy(() => import('./pages/ReservationsPage'));
const PortalCalendarPage = lazy(() => import('./pages/portal/PortalCalendarPage'));
const PortalMessagesPage = lazy(() => import('./pages/portal/PortalMessagesPage'));
const PortalArchivePage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalArchivePage }) => ({ default: PortalArchivePage })));
const PortalOverviewPage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalOverviewPage }) => ({ default: PortalOverviewPage })));
const PortalReportsPage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalReportsPage }) => ({ default: PortalReportsPage })));
const PortalServicePage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalServicePage }) => ({ default: PortalServicePage })));
const PortalServicesPage = lazy(() => import('./pages/portal/PortalRecords').then(({ PortalServicesPage }) => ({ default: PortalServicesPage })));

function Workspace({ portal = false }) {
  const { t } = useLanguage();
  const { activeUser, connection, refresh } = useCrm();
  const location = useLocation();

  if (!activeUser && connection === 'loading') {
    return <main className="workspace-message" role="status">{t("Opening your workspace…")}</main>;
  }
  if (!activeUser && connection === 'unavailable') return <ServiceUnavailablePage onRetry={refresh} />;
  if (!activeUser) return <Navigate to="/login" state={{ from: location.pathname + location.search + location.hash }} replace />;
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
  const { backendStatus, checkBackend } = useCrm();
  if (backendStatus === 'offline') return <ServiceUnavailablePage onRetry={checkBackend} />;

  return (
    <Routes>
      <Route path="/registration" element={<AccessPage />} />
      <Route path="/login" element={<AccessPage />} />
      <Route element={<Workspace portal />}>
        <Route path="portal" element={<PortalOverviewPage />} />
        <Route path="portal/services" element={<PortalServicesPage />} />
        <Route path="portal/services/:id" element={<PortalServicePage />} />
        <Route path="portal/settings" element={<SettingsPage />} />
        <Route path="portal/calendar" element={<PortalCalendarPage />} />
        <Route path="portal/archive" element={<PortalArchivePage />} />
        <Route path="portal/reports" element={<PortalReportsPage />} />
        <Route path="portal/messages" element={<PortalMessagesPage />} />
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
        <Route path="calendar" element={<Access permission="clientsView"><CalendarPage /></Access>} />
        <Route path="communications" element={<Access permission="communicationsManage"><CommunicationsPage /></Access>} />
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
