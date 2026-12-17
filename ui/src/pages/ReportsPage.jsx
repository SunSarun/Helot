import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useCrm } from '../context/CrmContext';
import { SERVICE_CATALOG } from '../data/serviceCatalog';
import { activitySeries, dateKey, dueWithin, todayKey } from '../lib/dates';
import {
  PageHeader,
  SecondaryButton,
  KpiCard,
  FilterSelect,
} from '../components/ui/Primitives';

const SERVICE_BAR_COLORS = [
  '#5E3A78',
  '#0F6B66',
  '#8C4F72',
  '#9A6314',
  '#645B73',
];

export default function ReportsPage() {
  const { t } = useLanguage();
  const { clients, engagements, documents, tasks, invoices, activeRole, notify } = useCrm();
  const [period, setPeriod] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const permissions = activeRole.permissions;
  const today = todayKey();
  const month = today.slice(0, 7);
  const [year, monthNumber] = month.split('-').map(Number);
  const previousMonth = new Date(Date.UTC(year, monthNumber - 2, 1)).toISOString().slice(0, 7);
  const quarterStart = `${year}-${String(Math.floor((monthNumber - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
  const periods = [
    { value: 'all', label: 'All dates' },
    { value: 'month', label: 'This month' },
    { value: 'previous', label: 'Last month' },
    { value: 'quarter', label: 'This quarter' },
  ];
  const assignees = [...new Set(tasks.map((task) => task.assignee))].sort();

  const summary = useMemo(() => {
    const inPeriod = (date) => {
      const key = dateKey(date);
      if (period === 'all') return true;
      if (period === 'month') return key.startsWith(month);
      if (period === 'previous') return key.startsWith(previousMonth);
      return key >= quarterStart && key <= today;
    };

    const catalog = SERVICE_CATALOG.filter((service) => serviceFilter === 'ALL' || service.id === serviceFilter);
    const matchesService = (name) => serviceFilter === 'ALL'
      || catalog.some((service) => [service.name, service.shortName].includes(name));
    const serviceClients = new Set(engagements.filter((item) => catalog.some((service) => service.id === item.serviceId)).map((item) => item.clientId));
    const scope = clients.filter((item) => serviceFilter === 'ALL' || serviceClients.has(item.id) || matchesService(item.primaryService));
    const activeEngagements = engagements.filter((item) => item.status === 'Active' && matchesService(item.serviceName)
      && (period === 'all' || dateKey(item.contractStart) <= (period === 'previous' ? `${previousMonth}-31` : today)));
    const agedTasks = tasks.filter((item) => matchesService(item.serviceName) && (teamFilter === 'ALL' || item.assignee === teamFilter));
    const periodTasks = agedTasks.filter((item) => inPeriod(item.dueFullDate));
    const completedTasks = periodTasks.filter((item) => item.status === 'Completed').length;
    const periodInvoices = invoices.filter((item) => inPeriod(item.issuedFullDate)
      && (matchesService(item.serviceName) || serviceClients.has(item.clientId)));
    const paidTotal = periodInvoices.reduce((sum, item) => sum + item.paidAmount, 0);
    const outstandingTotal = periodInvoices.reduce((sum, item) => sum + item.balance, 0);
    const total = paidTotal + outstandingTotal;
    const categoryCounts = catalog.map((service, index) => ({
      label: service.shortName,
      count: new Set(activeEngagements.filter((item) => item.serviceId === service.id).map((item) => item.clientId)).size,
      color: SERVICE_BAR_COLORS[index % SERVICE_BAR_COLORS.length],
    }));
    const maxCount = Math.max(1, ...categoryCounts.map((entry) => entry.count));
    const end = period === 'previous' ? `${previousMonth}-01` : today;
    const months = period === 'all' ? 8 : period === 'quarter' ? (Number(month.slice(5)) - 1) % 3 + 1 : 1;
    const trend = activitySeries(scope.filter((item) => inPeriod(item.createdOn)), [], end, months);
    const progress = [...new Set(periodTasks.map((item) => item.assignee))].sort().map((name) => {
      const assigned = periodTasks.filter((item) => item.assignee === name);
      const done = assigned.filter((item) => item.status === 'Completed').length;
      return { name, done, total: assigned.length, pct: done / assigned.length * 100 };
    });

    return {
      activeClients: scope.filter((item) => item.status === 'Active').length,
      newClients: scope.filter((item) => period === 'all' ? item.isNewThisMonth : inPeriod(item.createdOn)).length,
      inactiveClients: scope.filter((item) => item.status === 'Inactive').length,
      activeServices: activeEngagements.length,
      completedTasks,
      completionRate: periodTasks.length ? Math.round(completedTasks / periodTasks.length * 100) : 0,
      paidTotal,
      outstandingTotal,
      collectionPct: total ? Math.round(paidTotal / total * 100) : 0,
      pendingDocsCount: documents.filter((item) => item.status !== 'Received' && matchesService(item.serviceName)).length,
      upcomingDeadlinesCount: agedTasks.filter((item) => item.status !== 'Completed' && dueWithin(item.dueFullDate)).length,
      categoryCounts: categoryCounts.map((entry) => ({ ...entry, pct: entry.count / maxCount * 100 })),
      employeeProgress: progress,
      trend,
    };
  }, [clients, engagements, documents, tasks, invoices, period, month, previousMonth, quarterStart, today, serviceFilter, teamFilter]);

  const handleExportReport = () => {
    const lines = [
      `Shalom Solution CRM Report (${periods.find((item) => item.value === period).label})`,
      `Active Clients,${summary.activeClients}`,
      `New Clients,${summary.newClients}`,
      `Inactive Clients,${summary.inactiveClients}`,
      `Active Services,${summary.activeServices}`,
      `Pending Documents,${summary.pendingDocsCount}`,
      `Upcoming Deadlines,${summary.upcomingDeadlinesCount}`,
      `Tasks Completed,${summary.completedTasks}`,
      ...(permissions.billingManage ? [`Payments Collected,${summary.paidTotal}`, `Outstanding Payments,${summary.outstandingTotal}`] : []),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'shalom-crm-report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(t("Exported CRM performance report to CSV."));
  };

  const maxTrend = Math.max(1, ...summary.trend.map((item) => item.clients));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Reports")}
        subtitle={t("Explore client, service, workload, document, and payment performance.")}
        actions={<SecondaryButton onClick={handleExportReport}>{t("Export Report")}</SecondaryButton>}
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
                ...SERVICE_CATALOG.map((s) => ({ value: s.id, label: s.shortName })),
              ]}
            />
          </div>
          {permissions.tasksManage && <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8E869C] mb-1.5">
              {t("Employee")}
            </p>
            <FilterSelect
              value={teamFilter}
              label={t("Employee")}
              onChange={setTeamFilter}
              options={[
                { value: 'ALL', label: 'All employees' },
                ...assignees.map((name) => ({ value: name, label: name })),
              ]}
            />
          </div>}
        </div>
        <span className="text-xs font-medium text-[#766E84]">
          {t`${summary.pendingDocsCount} pending docs • ${summary.upcomingDeadlinesCount} upcoming deadlines`}
        </span>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="N"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Active clients")}
          value={summary.activeClients}
          subtext={t`${summary.newClients} new ${t(period === 'all' ? 'this month' : 'in period')} · ${summary.inactiveClients} inactive`}
          subtextColor="text-[#0F6B66]"
        />
        {permissions.servicesManage && (
          <KpiCard
            code="A"
            iconBg="bg-[#E6F4F2]"
            iconText="text-[#0F6B66]"
            label={t("Active services")}
            value={summary.activeServices}
            subtext={t("Current engagement status")}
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
            label={t("Payments collected")}
            value={`$${summary.paidTotal.toLocaleString()}`}
            subtext={t`${summary.collectionPct}% of issued value`}
            subtextColor="text-[#9A6314]"
          />
        )}
      </div>

      {/* Middle Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {permissions.servicesManage && (
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Clients by service type")}</h2>
            <p className="text-xs text-[#766E84] mt-0.5 mb-5">
              {t("Distribution of active engagements")}
            </p>

            <div className="space-y-4">
              {summary.categoryCounts.map((row) => (
                <div key={row.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <span className="col-span-4 text-[#4E465C] font-medium truncate">
                    {t(row.label)}
                  </span>
                  <div className="col-span-7 h-2.5 rounded-full bg-[#F1EFF5] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                  <span className="col-span-1 text-right font-semibold text-[#1E1926] tabular-nums">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* New Client Trend */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <h2 className="text-[17px] font-bold text-[#1E1926]">{t("New client trend")}</h2>
          <p className="text-xs text-[#766E84] mt-0.5 mb-5">{t("Monthly client additions")}</p>

          <div className="h-44 flex items-end justify-between gap-1 sm:gap-3 border-b border-[#ECE9F1] px-2 pt-4">
            {summary.trend.map((item) => {
              const h = Math.round((item.clients / maxTrend) * 100);
              return (
                <div key={item.month} className="min-w-0 flex-1 flex flex-col items-center h-full justify-end">
                  <div
                    style={{ height: `${h}%` }}
                    title={t`${t(item.month)}: ${item.clients} clients`}
                    className="min-w-0 w-3/4 max-w-6 bg-[#401457] hover:bg-[#5B217A] rounded-t-lg transition-all"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between px-2 pt-2.5">
            {summary.trend.map((item) => (
              <span key={item.month} title={t(item.month)} className="min-w-0 flex-1 truncate text-center text-[11px] text-[#766E84] font-medium">
                {t(item.month)}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Employee Progress & Payment Collection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {permissions.tasksManage && (
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
            <h2 className="text-[17px] font-bold text-[#1E1926] mb-4">{t("Employee task progress")}</h2>
            <div className="space-y-4">
              {!summary.employeeProgress.length && <p className="text-sm text-[#665D74]">{t("No tasks match the current filters.")}</p>}
              {summary.employeeProgress.map((emp) => (
                <div key={emp.name} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <span className="col-span-3 font-medium text-[#3E374B] truncate">
                    {emp.name}
                  </span>
                  <div className="col-span-7 h-2 rounded-full bg-[#F1EFF5] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#5E3A78]"
                      style={{ width: `${emp.pct}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-semibold text-[#5A5268] tabular-nums">
                    {emp.done} / {emp.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {permissions.billingManage && (
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)] flex flex-col justify-between">
            <div>
              <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Payment collection")}</h2>
              <p className="text-xs text-[#766E84] mt-0.5">{t("Issued versus collected amounts")}</p>

              <div className="flex items-center gap-6 text-xs font-medium text-[#3E374B] mt-5 mb-4">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1E6F43]" />
                  {t("Collected")}
                </span>
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#9A6314]" />
                  {t("Outstanding")}
                </span>
              </div>

              <div className="w-full h-3.5 rounded-full bg-[#F1EFF5] overflow-hidden flex">
                <div
                  className="h-full bg-[#1E6F43] transition-all duration-300"
                  style={{ width: `${summary.collectionPct}%` }}
                />
                <div
                  className="h-full bg-[#9A6314] transition-all duration-300"
                  style={{ width: `${summary.paidTotal + summary.outstandingTotal > 0 ? 100 - summary.collectionPct : 0}%` }}
                />
              </div>

              <p className="text-xs font-semibold text-[#3E374B] mt-4">
                {t`$${summary.paidTotal.toLocaleString()} collected / $${summary.outstandingTotal.toLocaleString()} outstanding`}
              </p>
            </div>

            <div className="mt-5 pt-4 border-t border-[#F1EFF5] grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#F8F7FA] rounded-xl px-3.5 py-2.5">
                <span className="text-[#766E84]">{t("Pending documents")}</span>
                <p className="font-bold text-[#1E1926] text-sm mt-0.5">
                  {t`${summary.pendingDocsCount} outstanding`}
                </p>
              </div>
              <div className="bg-[#F8F7FA] rounded-xl px-3.5 py-2.5">
                <span className="text-[#766E84]">{t("Upcoming deadlines")}</span>
                <p className="font-bold text-[#1E1926] text-sm mt-0.5">
                  {t`${summary.upcomingDeadlinesCount} open tasks`}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
