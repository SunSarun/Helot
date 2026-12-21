import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useCrm } from '../context/CrmContext';
import { activitySeries, dateKey, dueWithin, reportingRange, todayKey } from '../lib/dates';
import { ChartLegend, CollectionChart, CountRows, TimeCountChart } from '../components/ui/DataCharts';
import {
  PageHeader,
  SecondaryButton,
  KpiCard,
  FilterSelect,
} from '../components/ui/Primitives';

export default function ReportsPage() {
  const { language, t } = useLanguage();
  const { clients, engagements, documents, tasks, invoices, services, activeRole, notify } = useCrm();
  const [period, setPeriod] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const permissions = activeRole.permissions;
  const today = todayKey();
  const periods = [
    { value: 'all', label: 'All dates' },
    { value: 'month', label: 'This month' },
    { value: 'previous', label: 'Last month' },
    { value: 'quarter', label: 'This quarter' },
  ];
  const assignees = [...new Set(tasks.map((task) => task.assignee))].sort();

  const summary = useMemo(() => {
    const range = reportingRange(period, today);
    const inPeriod = (date) => {
      const key = dateKey(date);
      return key && key >= range.start && (!range.end || key <= range.end);
    };
    const recordedInPeriod = (date) => inPeriod(date) && dateKey(date) <= today;

    const catalog = services.filter((service) => serviceFilter === 'ALL' || service.id === serviceFilter);
    const relatedEngagements = engagements.filter((item) => serviceFilter === 'ALL' || item.serviceId === serviceFilter);
    const serviceNames = new Set([
      ...catalog.flatMap((service) => [service.name, service.shortName]),
      ...relatedEngagements.flatMap((item) => [item.serviceName, item.serviceShort]),
    ]);
    const matchesService = (name) => serviceFilter === 'ALL' || serviceNames.has(name);
    const serviceClients = new Set(relatedEngagements.map((item) => item.clientId));
    const scope = clients.filter((item) => serviceFilter === 'ALL' || serviceClients.has(item.id) || matchesService(item.primaryService));
    const activeEngagements = relatedEngagements.filter((item) => item.status === 'Active' && recordedInPeriod(item.contractStart));
    const agedTasks = tasks.filter((item) => matchesService(item.serviceName) && (teamFilter === 'ALL' || item.assignee === teamFilter));
    const periodTasks = agedTasks.filter((item) => inPeriod(item.dueFullDate));
    const completedTasks = periodTasks.filter((item) => item.status === 'Completed').length;
    const periodInvoices = invoices.filter((item) => recordedInPeriod(item.issuedFullDate) && matchesService(item.serviceName));
    const paidTotal = periodInvoices.reduce((sum, item) => sum + item.paidAmount, 0);
    const outstandingTotal = periodInvoices.reduce((sum, item) => sum + item.balance, 0);
    const total = paidTotal + outstandingTotal;
    const categoryCounts = catalog.map((service) => ({
      id: service.id,
      label: service.shortName,
      total: new Set(activeEngagements.filter((item) => item.serviceId === service.id).map((item) => item.clientId)).size,
    })).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
    // New clients, and service starts for people who manage services.
    const trend = activitySeries(scope, permissions.servicesManage ? relatedEngagements : [], { start: range.start, end: range.end && range.end < today ? range.end : today });
    // The team's tasks right now, by status (not limited to the period).
    const statusTotals = ['Not Started', 'In Progress', 'Review', 'Completed'].map((status) => ({
      status, total: agedTasks.filter((item) => item.status === status).length,
    }));
    const taskTotals = new Map();
    for (const task of periodTasks) {
      const totals = taskTotals.get(task.assignee) ?? { done: 0, total: 0 };
      totals.done += Number(task.status === 'Completed');
      totals.total += 1;
      taskTotals.set(task.assignee, totals);
    }
    const progress = [...taskTotals.entries()]
      .map(([name, totals]) => ({ name, ...totals }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

    return {
      activeClients: scope.filter((item) => item.status === 'Active').length,
      newClients: scope.filter((item) => recordedInPeriod(item.createdOn)).length,
      inactiveClients: scope.filter((item) => item.status === 'Inactive').length,
      activeServices: activeEngagements.length,
      completedTasks,
      completionRate: periodTasks.length ? Math.round(completedTasks / periodTasks.length * 100) : 0,
      paidTotal,
      outstandingTotal,
      collectionShare: total ? paidTotal / total : null,
      pendingDocsCount: documents.filter((item) => item.status !== 'Received' && matchesService(item.serviceName)).length,
      upcomingDeadlinesCount: agedTasks.filter((item) => item.status !== 'Completed' && dueWithin(item.dueFullDate)).length,
      categoryCounts,
      employeeProgress: progress,
      trend,
      statusTotals,
      overdueTasks: agedTasks.filter((item) => item.isOverdue).length,
      openTasks: agedTasks.filter((item) => item.status !== 'Completed').length,
    };
  }, [clients, engagements, documents, tasks, invoices, services, period, today, serviceFilter, teamFilter, permissions.servicesManage]);

  const handleExportReport = () => {
    const lines = [
      `Shalom Solution CRM Report (${periods.find((item) => item.value === period).label})`,
      `Active Clients,${summary.activeClients}`,
      `New Clients,${summary.newClients}`,
      `Inactive Clients,${summary.inactiveClients}`,
      ...(permissions.servicesManage ? [`Active Services,${summary.activeServices}`] : []),
      ...(permissions.confidentialDocs ? [`Pending Documents,${summary.pendingDocsCount}`] : []),
      ...(permissions.tasksManage ? [`Upcoming Deadlines,${summary.upcomingDeadlinesCount}`, `Tasks Completed,${summary.completedTasks}`] : []),
      ...(permissions.billingManage ? [`Payments Collected,${summary.paidTotal}`, `Outstanding Payments,${summary.outstandingTotal}`] : []),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'helot-crm-report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(t("Exported CRM performance report to CSV."));
  };

  const numbers = new Intl.NumberFormat(language);
  const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });
  const currency = new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' });
  // Only count records this role can open.
  const workload = [
    permissions.confidentialDocs && t`${summary.pendingDocsCount} pending docs`,
    permissions.tasksManage && t`${summary.upcomingDeadlinesCount} upcoming deadlines`,
  ].filter(Boolean).join(' • ');
  const taskSeries = [
    { key: 'completed', label: 'Completed', tone: 'green' },
    { key: 'remaining', label: 'Remaining', tone: 'gray' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Reports")}
        subtitle={t("Numbers and charts for clients, work and payments.")}
        actions={<SecondaryButton onClick={handleExportReport}>{t("Export summary")}</SecondaryButton>}
      />

      {/* Filters Row */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] p-4 shadow-[0_1px_2px_rgba(25,12,42,0.03)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 max-w-2xl">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8E869C] mb-1.5">
              {t("Reporting Period")}
            </p>
            <FilterSelect
              value={period}
              onChange={setPeriod}
              label={t("Reporting period")}
              options={periods}
            />
          </div>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8E869C] mb-1.5">
              {t("Service Type")}
            </p>
            <FilterSelect
              value={serviceFilter}
              label={t("Service type")}
              onChange={setServiceFilter}
              options={[
                { value: 'ALL', label: 'All services' },
                ...services.map((s) => ({ value: s.id, label: s.shortName })),
              ]}
            />
          </div>
          {permissions.tasksManage && <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8E869C] mb-1.5">
              {t("Task assignee")}
            </p>
            <FilterSelect
              value={teamFilter}
              label={t("Task assignee")}
              onChange={setTeamFilter}
              options={[
                { value: 'ALL', label: 'All employees' },
                ...assignees.map((name) => ({ value: name, label: name })),
              ]}
            />
          </div>}
        </div>
        {workload && <span className="text-xs font-medium text-[#766E84]">{workload}</span>}
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="N"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Active clients")}
          value={summary.activeClients}
          subtext={t`${summary.newClients} new ${t('in period')} · ${summary.inactiveClients} inactive`}
          subtextColor="text-[#0F6B66]"
        />
        {permissions.servicesManage && (
          <KpiCard
            code="A"
            iconBg="bg-[#E6F4F2]"
            iconText="text-[#0F6B66]"
            label={t("Active services")}
            value={summary.activeServices}
            subtext={t("Started in the selected period")}
            subtextColor="text-[#0F6B66]"
          />
        )}
        {permissions.tasksManage && (
          <KpiCard
            code="T"
            iconBg="bg-[#F3ECF8]"
            iconText="text-[#4F2170]"
            label={t("Tasks completed")}
            value={summary.completedTasks}
            subtext={t`${summary.completionRate}% completion rate`}
          />
        )}
        {permissions.billingManage && (
          <KpiCard
            code="P"
            iconBg="bg-[#FDF4E3]"
            iconText="text-[#9A6314]"
            label={t("Paid on selected invoices")}
            value={currency.format(summary.paidTotal)}
            subtext={summary.collectionShare == null ? t("No invoice value in this period.") : t`${percent.format(summary.collectionShare)} of invoice value`}
            subtextColor="text-[#9A6314]"
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:[&>section:last-child:nth-child(odd)]:col-span-2">
        {permissions.servicesManage && (
          <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Clients by service type")}</h2>
            <p className="mt-0.5 text-xs text-[#766E84]">{t("Unique clients per service with an active engagement started in the selected period.")}</p>
            <CountRows rows={summary.categoryCounts.map(({ id, label, total }) => ({
              id, label: t(label), total, segments: [{ tone: 'plum', value: total }],
            }))} />
          </section>
        )}
        <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
          <h2 className="text-[17px] font-bold text-[#1E1926]">{t(permissions.servicesManage ? "New clients and services" : "New client trend")}</h2>
          <p className="mt-0.5 text-xs text-[#766E84]">{t(summary.trend[0]?.yearly
            ? (permissions.servicesManage ? "New clients and service starts by year" : "Yearly client additions")
            : (permissions.servicesManage ? "New clients and service starts by month" : "Monthly client additions"))}</p>
          <TimeCountChart rows={summary.trend} series={[
            { key: 'clients', label: 'New clients', tone: 'plum' },
            ...(permissions.servicesManage ? [{ key: 'services', label: 'Service starts', tone: 'teal' }] : []),
          ]} />
        </section>
        {permissions.tasksManage && (
          <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Tasks by status")}</h2>
            <p className="mt-0.5 text-xs text-[#766E84]">{t("All tasks right now, whatever their deadline")}</p>
            <CountRows rows={summary.statusTotals.map(({ status, total }) => ({
              id: status, label: t(status), total,
              segments: [{ tone: { 'Not Started': 'gray', 'In Progress': 'teal', Review: 'amber', Completed: 'green' }[status], value: total }],
            }))} />
            <p className="mt-4 text-xs text-[#665D74]">{t`${numbers.format(summary.overdueTasks)} of ${numbers.format(summary.openTasks)} open tasks are overdue`}</p>
          </section>
        )}
        {permissions.tasksManage && (
          <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Employee task progress")}</h2>
            <p className="mb-3 mt-0.5 text-xs text-[#766E84]">{t("Tasks with deadlines in the selected period")}</p>
            <ChartLegend series={taskSeries} />
            <CountRows rows={summary.employeeProgress.map(({ name, done, total }) => ({
              id: name, label: name, total, detail: t`${numbers.format(done)} of ${numbers.format(total)} completed`,
              segments: [{ tone: 'green', value: done }, { tone: 'gray', value: total - done }],
            }))} />
          </section>
        )}
        {permissions.billingManage && (
          <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Payment collection")}</h2>
            <p className="mt-0.5 text-xs text-[#766E84]">{t("Current balances for invoices issued in the selected period")}</p>
            <CollectionChart paid={summary.paidTotal} outstanding={summary.outstandingTotal} />
          </section>
        )}
      </div>
    </div>
  );
}
