import { useLanguage } from './locales/language';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { CrmProvider, useCrm } from './context/CrmContext';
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

function Workspace() {
  const { t } = useLanguage();
  const { activeUser, connection } = useCrm();
  const location = useLocation();

  if (!activeUser && connection === 'loading') {
    return <main className="workspace-message" role="status">{t("Opening your workspace…")}</main>;
  }
  if (!activeUser) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  return <WorkspaceLayout><Outlet /></WorkspaceLayout>;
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
  return (
    <CrmProvider>
      <Routes>
        <Route path="/registration" element={<AccessPage />} />
        <Route path="/login" element={<AccessPage />} />
        <Route element={<Workspace />}>
          <Route index element={<Navigate to="/overview" replace />} />
          <Route path="overview" element={<OverviewPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="clients/:id" element={<ClientDetailPage />} />
          <Route path="services" element={<Access permission="servicesManage"><ServicesPage /></Access>} />
          <Route path="documents" element={<Access permission="confidentialDocs"><DocumentsPage /></Access>} />
          <Route path="tasks" element={<Access permission="tasksManage"><TasksPage /></Access>} />
          <Route path="communications" element={<Access permission="tasksManage"><CommunicationsPage /></Access>} />
          <Route path="billing" element={<Access permission="billingManage"><BillingPage /></Access>} />
          <Route path="reports" element={<Access permission="reportsExport"><ReportsPage /></Access>} />
          <Route path="users" element={<Access permission="userAdmin"><UsersAccessPage /></Access>} />
          <Route path="dashboard/*" element={<Navigate to="/overview" replace />} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Route>
      </Routes>
    </CrmProvider>
  );
}
