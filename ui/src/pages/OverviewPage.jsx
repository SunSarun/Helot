import { useLanguage } from '../locales/language';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, ClipboardList, Inbox, ListChecks } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { activitySeries, dateKey, todayKey } from '../lib/dates';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { CountRows, TimeCountChart } from '../components/ui/DataCharts';
import {
  KpiCard,
  PageHeader,
  PrimaryButton,
  StatusBadge,
  AvatarMonogram,
} from '../components/ui/Primitives';

export default function OverviewPage() {
  const { activeRole } = useCrm();
  return activeRole.permissions.clientsAll ? <ManagementOverview /> : <AssignedOverview />;
}

function AssignedOverview() {
  const { t, formatDate } = useLanguage();
  const { activeRole, clients, engagements, tasks, invoices } = useCrm();
  const isFinance = activeRole.permissions.billingManage;
  const openTasks = tasks.filter((task) => task.status !== 'Completed');
  const openInvoices = invoices.filter((invoice) => invoice.balance > 0);
  const records = isFinance ? openInvoices : openTasks;
  const target = isFinance ? 'billing' : 'tasks';
  const queue = [...records].sort((a, b) => dateKey(a.dueFullDate).localeCompare(dateKey(b.dueFullDate))).slice(0, 6);
  const overdue = records.filter((record) => record.isOverdue).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(isFinance ? 'Finance overview' : 'Agent overview')}
        subtitle={t(isFinance ? 'Review invoices and collections for your assigned clients.' : 'Review your assigned clients, tasks, and service milestones.')}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard code="CL" label={t('Assigned clients')} value={clients.length} />
        <KpiCard code={isFinance ? '$' : 'TSK'} label={t(isFinance ? 'Open invoices' : 'Open tasks')} value={records.length} />
        <KpiCard code="!" label={t('Overdue')} value={overdue} />
      </div>
      <section className="rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold">{t(isFinance ? 'Invoices due' : 'My task queue')}</h2>
          <Link to={`/${target}`} className="text-sm font-semibold text-[#401457] hover:underline">
            {t(isFinance ? 'Billing & Invoices' : 'View all tasks')}
          </Link>
        </div>
        {queue.length ? (
          <ul className="divide-y divide-[#F1EFF5]">
            {queue.map((record) => (
              <li key={record.id}>
                <Link to={`/${target}?record=${encodeURIComponent(record.id)}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:bg-[#FAF9FC]">
                  <span>
                    <span className="block text-sm font-semibold">{isFinance ? t(record.serviceName) : record.title}</span>
                    <span className="block text-xs text-[#766E84]">{record.clientName} · {formatDate(record.dueFullDate)}</span>
                  </span>
                  <StatusBadge label={record.isOverdue ? 'Overdue' : record.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-[#766E84]">{t(isFinance ? 'No outstanding invoices.' : 'No assigned tasks are open.')}</p>}
      </section>
      {!isFinance && (
        <section className="rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold">{t('Service progress tracker')}</h2>
            <Link to="/services" className="text-sm font-semibold text-[#401457] hover:underline">{t('Services')}</Link>
          </div>
          {engagements.filter(({ status }) => status !== 'Completed').slice(0, 4).map((service) => (
            <Link key={service.id} to={`/services?progress=${encodeURIComponent(service.id)}`} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1EFF5] py-3 text-sm hover:bg-[#FAF9FC]">
              <span>{service.clientName} · {t(service.serviceName)}</span>
              <span className="font-semibold">{service.progress?.percent ?? 0}%</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}

function ManagementOverview() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const {
    activeRole,
    clients,
    engagements,
    services,
    documents,
    tasks,
    invoices,
    activities,
    openModal,
  } = useCrm();

  const { data: reservationData } = useWorkspaceData(activeRole.permissions.reservationsManage ? '/reservations' : null);

  const metrics = useMemo(() => {
    const activeClients = clients.filter((c) => c.status === 'Active').length;
    const newClients = clients.filter((c) => c.isNewThisMonth).length;
    const inactiveClients = clients.filter((c) => c.status === 'Inactive').length;

    const activeServices = engagements.filter((e) => e.status === 'Active').length;
    const pendingDocs = documents.filter((d) => d.status === 'Pending' || d.status === 'Missing').length;
    const missingDocs = documents.filter((d) => d.status === 'Missing').length;

    const openInvoices = invoices.filter((i) => i.balance > 0);
    const outstandingTotal = openInvoices.reduce((sum, i) => sum + i.balance, 0);

    return {
      activeClients,
      newClients,
      inactiveClients,
      activeServices,
      pendingDocs,
      missingDocs,
      outstandingTotal,
      openInvoicesCount: openInvoices.length,
    };
  }, [clients, engagements, documents, invoices]);

  const upcomingDeadlines = useMemo(() => {
    return tasks
      .filter((t) => t.status !== 'Completed' && dateKey(t.dueFullDate) >= todayKey())
      .sort((left, right) => dateKey(left.dueFullDate).localeCompare(dateKey(right.dueFullDate)))
      .slice(0, 4);
  }, [tasks]);

  const today = todayKey();
  const [year, month] = today.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 8, 1)).toISOString().slice(0, 10);
  const series = activitySeries(clients, engagements, { start, end: today });
  const taskCounts = [
    ['Not Started', 'gray'],
    ['In Progress', 'teal'],
    ['Review', 'amber'],
    ['Completed', 'green'],
  ].map(([status, tone]) => {
    const total = tasks.filter((task) => task.status === status).length;
    return { id: status, label: t(status), total, segments: [{ tone, value: total }] };
  });
  const otherTasks = tasks.length - taskCounts.reduce((sum, item) => sum + item.total, 0);
  if (otherTasks) taskCounts.push({
    id: 'other', label: t('Other statuses'), total: otherTasks, segments: [{ tone: 'gray', value: otherTasks }],
  });
  const overdue = tasks.filter((task) => task.isOverdue || task.status === 'Overdue').length;
  const reservationsToReview = reservationData?.reservations.filter(({ status }) => !status || status === 'New').length;
  const remainingServices = engagements.filter((item) => item.status !== 'Completed' && item.progress?.percent < 100).length;
  const priorities = [
    activeRole.permissions.reservationsManage && {
      title: t("Reservations"), detail: reservationsToReview == null ? t("Review consultation requests") : t`${reservationsToReview} new requests`,
      to: '/reservations', icon: Inbox,
    },
    activeRole.permissions.servicesManage && {
      title: t("Service progress tracker"), detail: t`${remainingServices} engagements with work remaining`, to: '/services', icon: ListChecks,
    },
    activeRole.permissions.confidentialDocs && {
      title: t("Document checklist"), detail: t`${metrics.pendingDocs} outstanding documents`, to: '/documents', icon: ClipboardList,
    },
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Overview")}
        subtitle={t("A live snapshot of client relationships, service delivery, and team activity.")}
        actions={activeRole.permissions.clientsEdit && (
          <PrimaryButton onClick={() => openModal('newClient')}>
            {t("New Client")}
          </PrimaryButton>
        )}
      />

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="CL"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Active clients")}
          value={metrics.activeClients}
          subtext={t`${metrics.newClients} new this month · ${metrics.inactiveClients} inactive`}
          subtextColor="text-[#0F6B66]"
          onClick={() => navigate('/clients')}
        />
        {activeRole.permissions.servicesManage && (
          <KpiCard
            code="SV"
            iconBg="bg-[#E6F4F2]"
            iconText="text-[#0F6B66]"
            label={t("Active services")}
            value={metrics.activeServices}
            subtext={t`${services.length} service types configured`}
            subtextColor="text-[#766E84]"
            onClick={() => navigate('/services')}
          />
        )}
        {activeRole.permissions.confidentialDocs && (
          <KpiCard
            code="DOC"
            iconBg="bg-[#FDF4E3]"
            iconText="text-[#9A6314]"
            label={t("Pending documents")}
            value={metrics.pendingDocs}
            subtext={t`${metrics.missingDocs} missing need attention`}
            subtextColor="text-[#9A6314]"
            onClick={() => navigate('/documents')}
          />
        )}
        {activeRole.permissions.billingManage && (
          <KpiCard
            code="$"
            iconBg="bg-[#FCE9ED]"
            iconText="text-[#A42843]"
            label={t("Outstanding invoices")}
            value={`$${metrics.outstandingTotal.toLocaleString()}`}
            subtext={t`${metrics.openInvoicesCount} invoices outstanding`}
            subtextColor="text-[#A42843]"
            onClick={() => navigate('/billing')}
          />
        )}
      </div>

      {priorities.length > 0 && (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label={t("Workflow shortcuts")}>
          {priorities.map(({ title, detail, to, icon: Icon }) => (
            <Link key={to} to={to} className="flex items-center gap-3 rounded-xl border border-[#ECE9F1] bg-white p-4 hover:border-[#CBB9D8]">
              <Icon size={20} className="shrink-0 text-[#401457]" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#1E1926]">{title}</span>
                <span className="block text-xs text-[#766E84]">{detail}</span>
              </span>
              <ArrowRight size={15} className="shrink-0 text-[#665D74]" aria-hidden="true" />
            </Link>
          ))}
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6 lg:col-span-7">
          <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Client & service activity")}</h2>
          <p className="mt-0.5 text-xs text-[#766E84]">{t("New clients and service starts by month")}</p>
          <TimeCountChart rows={series} series={[
            { key: 'clients', label: 'New clients', tone: 'plum' },
            { key: 'services', label: 'Service starts', tone: 'teal' },
          ]} />
        </section>
        <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6 lg:col-span-5">
          <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Task status")}</h2>
          <p className="mt-0.5 text-xs text-[#766E84]">{t("Current workload across the team")}</p>
          <CountRows rows={taskCounts} />
          <p className="mt-4 flex flex-wrap gap-2 text-xs">
            <StatusBadge label="Overdue" />
            <span className="self-center text-[#665D74]">{t`${overdue} of ${tasks.length} tasks`}</span>
          </p>
        </section>
      </div>

      {/* Bottom Row: Upcoming Deadlines & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Upcoming Deadlines */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Upcoming deadlines")}</h2>
              <p className="text-xs text-[#766E84] mt-0.5">{t("Priority work requiring attention")}</p>
            </div>
            {activeRole.permissions.tasksManage && (
              <div className="flex flex-wrap gap-3">
                <Link to="/calendar" className="text-xs font-semibold text-[#401457] hover:underline">{t("Open calendar")}</Link>
                <Link to="/tasks" className="text-xs font-semibold text-[#401457] hover:underline">{t("View all tasks")}</Link>
              </div>
            )}
          </div>

          <div className="divide-y divide-[#F1EFF5]">
            {upcomingDeadlines.map((task) => (
              <button
                type="button"
                key={task.id}
                onClick={() => navigate(`/tasks?record=${task.id}`)}
                className="w-full text-left py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-[#FAF9FC] px-2 -mx-2 rounded-xl cursor-pointer transition-colors"
              >
                <div className="min-w-[140px]">
                  <p className="text-sm font-semibold text-[#1E1926]">{task.clientName}</p>
                </div>
                <div className="flex-1 min-w-[160px]">
                  <p className="text-xs text-[#5A5268] truncate">{task.title}</p>
                </div>
                <div className="text-xs text-[#5A5268] font-medium whitespace-nowrap">
                  {formatDate(task.dueFullDate)}
                </div>
                <div className="shrink-0">
                  <StatusBadge label={task.isOverdue ? 'Overdue' : task.priority} />
                </div>
              </button>
            ))}
            {!upcomingDeadlines.length && <p className="py-5 text-sm text-[#665D74]">{t("No upcoming deadlines.")}</p>}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Recent activity")}</h2>
              <p className="text-xs text-[#766E84] mt-0.5">{t("Latest updates from your workspace")}</p>
            </div>
            {activeRole.permissions.historyView && <Link to="/archive" className="text-xs font-semibold text-[#401457] hover:underline">{t("Activity history")}</Link>}
          </div>

          <div className="divide-y divide-[#F1EFF5]">
            {!activities.length && <p className="py-5 text-sm text-[#665D74]">{t("No recent activity to show.")}</p>}
            {activities.slice(0, 4).map((act) => (
              <div
                key={act.id}
                onClick={() => act.clientId && navigate(`/clients/${act.clientId}`)}
                className={`py-3 flex items-center gap-3 ${
                  act.clientId ? 'cursor-pointer hover:bg-[#FAF9FC] px-2 -mx-2 rounded-xl' : ''
                }`}
              >
                <AvatarMonogram
                  initials={act.initials}
                  bg={act.avatarBg}
                  text={act.avatarText}
                  size="circle"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-[#1E1926] truncate">{act.text}</p>
                  <p className="text-xs text-[#766E84] truncate">
                    {act.target} • {formatDate(act.time)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
