import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { Link, useLocation, useParams, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, BriefcaseBusiness, FileStack, Link2, ListTodo, Lock, Plus, Users, Wallet } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import {
  Modal,
  SecondaryButton,
  PrimaryButton,
  KpiCard,
  KpiRow,
  StatusBadge,
  AvatarMonogram,
  PersonChip,
} from '../components/ui/Primitives';
import FilterBar from '../components/ui/FilterBar';
import { documentFilters, invoiceFilters, noteFilters, serviceFilters, taskFilters } from '../lib/listFilters';
import { useListFilters } from '../lib/useListFilters';
import { ProgressSummary } from '../components/ui/ServiceProgress';
import { formatMoney } from '../lib/money';
import SharedLinkSettings from './SharedLinkSettings';
import { ShareLinkButton } from '../components/billing/DocumentActions';
import DocumentTools from '../components/billing/DocumentTools';
import { invoiceDocument } from '../lib/billingDocuments';
import ClientUsersTab from './ClientUsersTab';
import ClientProfileRequest from './ClientProfileRequest';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'services', access: 'servicesManage', label: 'Services' },
  { id: 'documents', access: 'confidentialDocs', label: 'Documents' },
  { id: 'tasks', access: 'tasksManage', label: 'Tasks' },
  { id: 'communication', access: 'communicationsManage', label: 'Notes' },
  { id: 'billing', access: 'billingManage', label: 'Billing' },
  { id: 'users', label: 'Users' },
];

// The list on each tab: its filters, the texts its search reads, and its words.
const LISTS = {
  services: {
    rows: 'engagements', filters: (rows) => serviceFilters(rows), placeholder: 'Search services', count: '{0} services', none: 'No services assigned yet.',
    texts: (e, t) => [e.serviceName, e.serviceShort, t(e.serviceName), t(e.serviceShort), ...(e.owners || [e.owner])],
  },
  documents: {
    rows: 'documents', filters: (rows) => documentFilters(rows), placeholder: 'Search documents', count: '{0} documents', none: 'No documents on this checklist.',
    texts: (d, t) => [d.documentName, d.serviceName, t(d.serviceName), d.fileName],
  },
  tasks: {
    rows: 'tasks', placeholder: 'Search tasks', count: '{0} tasks', none: 'No tasks assigned to this client.',
    filters: (rows, canAssign) => taskFilters(rows, { canAssign, statuses: ['Not Started', 'In Progress', 'Review', 'Completed'] }),
    texts: (task, t) => [task.title, task.assignee, task.serviceName, t(task.serviceName)],
  },
  communication: {
    rows: 'communications', filters: (rows) => noteFilters(rows), placeholder: 'Search interactions', count: '{0} notes', none: 'No notes yet.',
    texts: (c) => [c.summary, c.meetingNotes, c.pendingRequest, c.employee],
  },
  billing: {
    rows: 'invoices', filters: (rows) => invoiceFilters(rows), placeholder: 'Search invoices', count: '{0} invoices', none: 'No invoices to show.',
    texts: (inv, t) => [inv.id, inv.serviceName, t(inv.serviceName)],
  },
};

export default function ClientDetailPage() {
  const { t, formatDate } = useLanguage();
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    clients,
    engagements,
    documents,
    tasks,
    communications,
    invoices,
    activeRole,
    activities,
    portalAccounts,
    photoByName,
    openModal,
    updateDocument,
    updateTask,
    downloadDocument,
  } = useCrm();

  const [params] = useSearchParams();
  // Back to the Clients list as it was left, with its search and filters.
  const { state } = useLocation();
  const listState = state?.clientList ?? '';
  const backToList = () => navigate(`/clients${listState}`);
  const tabs = TABS.filter((tab) => !tab.access || activeRole.permissions[tab.access]);
  const [showLinks, setShowLinks] = useState(false);
  // The tab is in the address with its list's filters, so both are there after opening a record and coming back.
  const visibleTab = tabs.find((tab) => tab.id === params.get('tab'))?.id || 'overview';
  const setActiveTab = (tab) => navigate({ search: tab === 'overview' ? '' : `?tab=${tab}` }, { replace: true, state });

  const client = clients.find((c) => c.id === id);

  const clientData = useMemo(() => {
    if (!client) return null;
    const cEngagements = engagements.filter((e) => e.clientId === client.id);
    const cDocs = documents.filter((d) => d.clientId === client.id);
    const cTasks = tasks.filter((t) => t.clientId === client.id);
    const cComms = communications.filter((c) => c.clientId === client.id);
    const cInvoices = invoices.filter((i) => i.clientId === client.id);

    const activeServices = cEngagements.filter((e) => e.status === 'Active').length;
    const recurringServices = cEngagements.filter(
      (e) => e.cycleLabel.includes('Recurring') || e.cycleLabel.includes('Ongoing')
    ).length;
    const receivedDocs = cDocs.filter((d) => d.status === 'Received').length;
    const outstandingDocs = cDocs.length - receivedDocs;
    const openTasks = cTasks.filter((t) => t.status !== 'Completed').length;
    const highPriorityTasks = cTasks.filter(
      (t) => t.status !== 'Completed' && (t.priority === 'High' || t.isOverdue)
    ).length;
    const outstandingAmount = cInvoices.reduce((s, i) => s + i.balance, 0);
    const unpaidCount = cInvoices.filter((i) => i.balance > 0).length;
    // The client's agent first, then everyone working on its services that are not completed yet.
    const agents = [...new Set([
      client.assignedManager,
      ...cEngagements.filter((e) => e.status !== 'Completed').flatMap((e) => (e.owners?.length ? e.owners : [e.owner])),
    ].filter(Boolean))];

    return {
      agents,
      engagements: cEngagements,
      documents: cDocs,
      tasks: cTasks,
      communications: cComms,
      invoices: cInvoices,
      activeServices,
      recurringServices,
      receivedDocs,
      totalDocs: cDocs.length,
      outstandingDocs,
      openTasks,
      highPriorityTasks,
      outstandingAmount,
      unpaidCount,
    };
  }, [client, engagements, documents, tasks, communications, invoices]);

  const shown = LISTS[visibleTab];
  const allRows = (shown && clientData?.[shown.rows]) || [];
  const list = useListFilters(shown ? shown.filters(allRows, activeRole.permissions.tasksAssign) : []);
  const rows = shown ? allRows.filter((row) => list.matches(row, shown.texts(row, t))) : [];
  const filterBar = allRows.length > 0 && (
    <FilterBar key={visibleTab} list={list} placeholder={shown.placeholder} searchClassName="sm:w-60" summary={t(shown.count).replace('{0}', rows.length)} />
  );
  const nothing = shown && !rows.length && (
    <p className="px-5 py-10 text-center text-sm text-muted">{t(allRows.length ? 'No matching records.' : shown.none)}</p>
  );

  if (!client || !clientData) {
    return (
      <div className="bg-surface rounded-2xl border border-line p-10 text-center">
        <p className="text-sm text-muted">{t("Client record not found.")}</p>
        <SecondaryButton className="mt-4" onClick={backToList}>
          {t("Back to Clients")}
        </SecondaryButton>
      </div>
    );
  }

  const companyAccounts = portalAccounts.filter((account) => account.clientId === client.id);
  const activeLogins = companyAccounts.filter((account) => account.status === 'Active').length;
  const invitedLogins = companyAccounts.filter((account) => account.status === 'Invited').length;
  const canViewConfidential = activeRole?.permissions?.confidentialDocs ?? true;
  const recent = activities.filter((activity) => activity.clientId === client.id).slice(0, 6);
  const canManageContracts = activeRole.permissions.contractsManage;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={backToList}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand-text cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t("All clients")}
        </button>
      </div>


      {/* Profile Header Card */}
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <AvatarMonogram
            initials={client.profileInitials || client.initials}
            src={client.logo}
            bg={client.avatarBg}
            text={client.avatarText}
            size="lg"
          />
          <div>
            <h1 className="text-xl font-semibold text-ink">{client.companyName}</h1>
            <p className="text-xs text-muted mt-0.5">
              {t("Client ID")} {client.code} • {t(client.businessType)}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <StatusBadge label={client.status} />
              {clientData.agents.length > 0 && (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  {t(clientData.agents.length === 1 ? "Agent:" : "Agents:")}
                  {clientData.agents.map((name) => (
                    <span key={name} className="text-body"><PersonChip name={name} photo={photoByName[name]} /></span>
                  ))}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 md:gap-5">
          {/* Contact persons live in the Users tab; the header shows how many people can sign in. */}
          <button type="button" onClick={() => setActiveTab('users')}
            className="flex items-center gap-2.5 rounded-xl border border-line px-3.5 py-2 text-left transition-colors hover:border-line-strong hover:bg-inset">
            <Users className="h-4 w-4 shrink-0 text-brand-text" aria-hidden="true" />
            <span className="text-xs">
              <span className="block font-semibold text-ink">
                {activeLogins === 1 ? t('1 portal login') : t`${activeLogins} portal logins`}
              </span>
              {invitedLogins > 0 && <span className="block text-warning">{invitedLogins === 1 ? t('1 invitation pending') : t`${invitedLogins} invitations pending`}</span>}
            </span>
          </button>
          {activeRole?.permissions?.clientsEdit && (
            <SecondaryButton onClick={() => openModal('editClient', client)}>
              {t("Edit details")}
            </SecondaryButton>
          )}
        </div>
      </div>

      <ClientProfileRequest client={client} />

      {/* Sub-navigation Tabs */}
      <div role="tablist" aria-label={t('Client sections')} className="border-b border-line flex items-center gap-6 overflow-x-auto px-1">
        {tabs.map((tab) => {
          const isActive = visibleTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px pb-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-brand-border text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {t(tab.label)}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {visibleTab === 'overview' && (
        <div className="space-y-5">
          <KpiRow>
            {activeRole.permissions.servicesManage && (
              <KpiCard
                icon={BriefcaseBusiness}
                iconBg="bg-brand-soft"
                iconText="text-brand-text"
                label={t("Active services")}
                value={clientData.activeServices}
                subtext={t`${clientData.recurringServices} recurring services`}
                onClick={() => setActiveTab('services')}
              />
            )}
            {activeRole.permissions.confidentialDocs && (
              <KpiCard
                icon={FileStack}
                iconBg="bg-warning-soft"
                iconText="text-warning"
                label={t("Documents received")}
                value={`${clientData.receivedDocs} / ${clientData.totalDocs}`}
                subtext={t`${clientData.outstandingDocs} outstanding`}
                subtextColor={clientData.outstandingDocs ? 'text-warning' : 'text-muted'}
                onClick={() => setActiveTab('documents')}
              />
            )}
            {activeRole.permissions.tasksManage && (
              <KpiCard
                icon={ListTodo}
                iconBg="bg-teal-soft"
                iconText="text-teal"
                label={t("Open tasks")}
                value={clientData.openTasks}
                subtext={t`${clientData.highPriorityTasks} high priority or overdue`}
                subtextColor={clientData.highPriorityTasks ? 'text-warning' : 'text-muted'}
                onClick={() => setActiveTab('tasks')}
              />
            )}
            {activeRole.permissions.billingManage && (
              <KpiCard
                icon={Wallet}
                iconBg="bg-danger-soft"
                iconText="text-danger"
                label={t("Outstanding")}
                value={formatMoney(clientData.outstandingAmount)}
                subtext={t`${clientData.unpaidCount} unpaid invoices`}
                subtextColor={clientData.unpaidCount ? 'text-danger' : 'text-muted'}
                onClick={() => setActiveTab('billing')}
              />
            )}
          </KpiRow>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Company Information */}
            <div className="lg:col-span-6 rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-ink">{t("Company information")}</h3>
                {!canViewConfidential && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning bg-warning-soft px-2.5 py-1 rounded-full">
                    <Lock className="w-3 h-3" /> {t("Restricted TIN")}
                  </span>
                )}
              </div>
              <dl className="space-y-3.5 text-[13px]">
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-muted">{t("Registration no.")}</dt>
                  <dd className="col-span-2 font-medium text-ink">
                    {canViewConfidential ? (client.registrationNumber || '—') : t("Restricted")}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-muted">{t("Tax / VAT TIN")}</dt>
                  <dd className="col-span-2 font-medium text-ink">
                    {canViewConfidential ? (client.taxVatTin || '—') : t("Restricted")}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-muted">{t("Business type")}</dt>
                  <dd className="col-span-2 font-medium text-ink">{t(client.businessType)}</dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-muted">{t("Address")}</dt>
                  <dd className="col-span-2 font-medium text-ink">{client.address}</dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-muted">{t("Primary email")}</dt>
                  <dd className="col-span-2 font-medium text-ink">
                    {client.companyEmail || client.email}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-muted">{t("Created on")}</dt>
                  <dd className="col-span-2 font-medium text-ink">{formatDate(client.createdOn)}</dd>
                </div>
              </dl>
            </div>

            {activeRole.permissions.servicesManage && (
            <div className="lg:col-span-6 rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-ink">{t("Service portfolio")}</h3>
                {canManageContracts && <button
                  type="button"
                  onClick={() => openModal('addService', { clientId: client.id })}
                  className="text-xs font-semibold text-brand-text hover:underline cursor-pointer"
                >
                  {t("+ New service")}
                </button>}
              </div>
              <div className="divide-y divide-line-soft">
                {clientData.engagements.length === 0 ? (
                  <p className="text-xs text-muted py-4">{t("No services assigned yet.")}</p>
                ) : (
                  clientData.engagements.map((eng) => (
                    <div key={eng.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex-1">
                        <p className="text-[13.5px] font-semibold text-ink">
                          {t(eng.serviceName)}
                        </p>
                        <p className="text-xs text-muted mt-0.5">{t(eng.cycleLabel)}</p>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Link to={`/services?progress=${encodeURIComponent(eng.id)}`} className="rounded-lg p-1 hover:bg-teal-soft"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </Link>
                        <StatusBadge label={eng.status} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            )}
          </div>

          {/* Recent Activity */}
          <section aria-labelledby="client-activity-title" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <h3 id="client-activity-title" className="border-b border-line px-5 py-4 text-base font-semibold text-ink">{t("Recent activity")}</h3>
            {recent.length ? (
              <ul className="divide-y divide-line-soft">
                {recent.map((activity) => (
                  <li key={activity.id} className="flex items-baseline justify-between gap-4 px-5 py-3 text-sm">
                    <span className="min-w-0 break-words text-ink">{activity.text}</span>
                    <time className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted">{formatDate(activity.time)}</time>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-6 text-sm text-muted">{t("No recent activity to show.")}</p>}
          </section>
        </div>
      )}

      {/* TAB 2: SERVICES */}
      {visibleTab === 'services' && (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-ink">{t("Services")}</h3>
              <p className="mt-0.5 text-[13px] text-muted">{t`All active, pending, and completed services for ${client.companyName}.`}</p>
            </div>
            {canManageContracts && <PrimaryButton onClick={() => openModal('addService', { clientId: client.id })}>
              <Plus className="w-4 h-4" /> {t("Add service")}
            </PrimaryButton>}
          </div>
          {filterBar}
          <SelectableList rows={rows} kind="engagements" describe={r => r.clientName + ' · ' + t(r.serviceName)}>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="cell-check"><SelectAllCheck /></th>
                    <th scope="col">{t("Service")}</th>
                    <th scope="col" className="hidden md:table-cell">{t("Cycle")}</th>
                    <th scope="col" className="hidden lg:table-cell">{t("Agent")}</th>
                    <th scope="col" className="hidden xl:table-cell">{t("Contract start")}</th>
                    <th scope="col" className="hidden sm:table-cell">{t("Contract end")}</th>
                    <th scope="col">{t("Progress")}</th>
                    <th scope="col">{t("Status")}</th>
                    {canManageContracts && <th scope="col" className="cell-actions hidden sm:table-cell"><span className="sr-only">{t("Actions")}</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((eng) => (
                    <tr key={eng.id}>
                      <td className="cell-check"><RowCheck row={eng} /></td>
                      <td>
                        <p className="font-semibold text-ink">{t(eng.serviceName)}</p>
                        <p className="text-xs text-muted md:hidden">
                          {t(eng.cycleLabel)}<span className="sm:hidden"> · {formatDate(eng.contractEnd)}</span>
                        </p>
                      </td>
                      <td className="hidden md:table-cell">{t(eng.cycleLabel)}</td>
                      <td className="hidden lg:table-cell">
                        <span className="flex flex-col gap-1">
                          {(eng.owners?.length ? eng.owners : [eng.owner]).filter(Boolean).map((name) => (
                            <PersonChip key={name} name={name} photo={photoByName[name]} />
                          ))}
                        </span>
                      </td>
                      <td className="hidden xl:table-cell whitespace-nowrap tabular-nums">{formatDate(eng.contractStart)}</td>
                      <td className="hidden sm:table-cell whitespace-nowrap tabular-nums">{formatDate(eng.contractEnd)}</td>
                      <td>
                        <Link to={`/services?progress=${encodeURIComponent(eng.id)}`} className="block rounded-lg p-1 hover:bg-teal-soft"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </Link>
                      </td>
                      <td>
                        <StatusBadge
                          label={eng.status}
                          actionLabel={canManageContracts ? t`Edit ${t(eng.serviceName)} for ${eng.clientName}` : undefined}
                          onClick={canManageContracts ? () => openModal('editService', { engagement: eng }) : undefined}
                        />
                      </td>
                      {canManageContracts && <td className="cell-actions hidden sm:table-cell">
                        <button type="button" className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer"
                          onClick={() => openModal('editService', { engagement: eng })}>{t("Edit contract")}</button>
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {nothing}
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 3: DOCUMENTS */}
      {visibleTab === 'documents' && (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-ink">{t("Document checklist")}</h3>
              <p className="mt-0.5 text-[13px] text-muted">
                {t`${clientData.receivedDocs} received, ${clientData.outstandingDocs} outstanding for ${client.companyName}.`}
              </p>
            </div>
            <PrimaryButton onClick={() => openModal('uploadDocument', { clientId: client.id })}>
              <Plus className="w-4 h-4" /> {t("Add document")}
            </PrimaryButton>
          </div>
          {filterBar}
          <SelectableList rows={rows} kind="documents" describe={r => r.clientName + ' · ' + t(r.documentName)}>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="cell-check"><SelectAllCheck /></th>
                    <th scope="col">{t("Document")}</th>
                    <th scope="col" className="hidden md:table-cell">{t("Service")}</th>
                    <th scope="col" className="hidden lg:table-cell">{t("File")}</th>
                    <th scope="col" className="hidden xl:table-cell">{t("Received")}</th>
                    <th scope="col" className="hidden sm:table-cell">{t("Status")}</th>
                    <th scope="col" className="cell-actions">{t("Update status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((doc) => (
                    <tr key={doc.id}>
                      <td className="cell-check"><RowCheck row={doc} /></td>
                      <td>
                        <p className="font-semibold text-ink">{doc.documentName}</p>
                        <p className="text-xs text-muted md:hidden">{t(doc.serviceName)}</p>
                        {doc.hasAttachment && (
                          <button type="button" className="break-all text-left text-xs text-brand-text hover:underline lg:hidden" onClick={() => downloadDocument(doc.id)}>
                            {doc.fileName}
                          </button>
                        )}
                      </td>
                      <td className="hidden md:table-cell">{t(doc.serviceName)}</td>
                      <td className="hidden lg:table-cell">{doc.hasAttachment ? (
                        <button type="button" className="text-brand-text hover:underline" onClick={() => downloadDocument(doc.id)}>
                          {doc.fileName}
                        </button>
                      ) : doc.fileName || '—'}</td>
                      <td className="hidden xl:table-cell whitespace-nowrap tabular-nums">{doc.receivedDate ? formatDate(doc.receivedDate) : '—'}</td>
                      <td className="hidden sm:table-cell"><StatusBadge label={doc.status} /></td>
                      <td className="cell-actions">
                        <select
                          aria-label={t`Status for ${doc.documentName}`}
                          value={doc.status}
                          onChange={(e) => updateDocument(doc.id, { status: e.target.value })}
                          className="h-8 cursor-pointer rounded-lg border border-line bg-field px-2 text-xs font-medium text-ink hover:border-line-strong"
                        >
                          <option value="Received">{t("Received")}</option>
                          <option value="Pending">{t("Pending")}</option>
                          <option value="Missing">{t("Missing")}</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {nothing}
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 4: TASKS */}
      {visibleTab === 'tasks' && (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-ink">{t("Tasks")}</h3>
              <p className="mt-0.5 text-[13px] text-muted">{t`Track employee responsibilities and deadlines for ${client.companyName}.`}</p>
            </div>
            {activeRole.permissions.tasksAssign && <PrimaryButton onClick={() => openModal('createTask', { clientId: client.id })}>
              <Plus className="w-4 h-4" /> {t("New task")}
            </PrimaryButton>}
          </div>
          {filterBar}
          <SelectableList rows={rows} kind="tasks" describe={r => [r.title, r.clientName, t(r.status)].filter(Boolean).join(' · ')}>
            <div className="divide-y divide-line-soft">
              {nothing || (
                rows.map((task) => (
                  <div key={task.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
                      <RowCheck row={task} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{task.title}</p>
                        <p className="text-xs text-muted">
                          {task.assignee} {t("• Due")} {formatDate(task.dueFullDate)} • {t(task.serviceName)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <StatusBadge label={task.isOverdue ? 'Overdue' : task.priority} />
                      <select
                        value={task.status}
                        onChange={(e) => updateTask(task.id, { status: e.target.value })}
                        aria-label={t`Status for ${task.title}`}
                        className="h-8 cursor-pointer rounded-lg border border-line bg-field px-2 text-xs font-medium text-ink hover:border-line-strong"
                      >
                        <option value="Not Started">{t("Not Started")}</option>
                        <option value="In Progress">{t("In Progress")}</option>
                        <option value="Review">{t("Review")}</option>
                        <option value="Completed">{t("Completed")}</option>
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 5: COMMUNICATION */}
      {visibleTab === 'communication' && (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-ink">{t("Call & meeting notes")}</h3>
              <p className="mt-0.5 text-[13px] text-muted">{t("What was discussed, what the client asked for, and when to follow up.")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link to={`/communications?view=chat&client=${encodeURIComponent(client.id)}`} className="text-sm font-semibold text-brand-text hover:underline">
                {t("Client messages")}
              </Link>
              <PrimaryButton onClick={() => openModal('logInteraction', { clientId: client.id })}>
                <Plus className="w-4 h-4" /> {t("Add note")}
              </PrimaryButton>
            </div>
          </div>
          {filterBar}
          <SelectableList rows={rows} kind="communications" describe={r => r.clientName + ' · ' + r.summary}>
            <div className="divide-y divide-line-soft">
              {nothing || (
                rows.map((c) => (
                  <div key={c.id} className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                    <RowCheck row={c} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{c.summary}</span>
                        <span className="text-[11px] font-medium text-muted">({t(c.channel)})</span>
                      </div>
                      <p className="text-xs text-body mt-1">{c.meetingNotes}</p>
                      {c.pendingRequest && (
                        <p className="text-xs text-warning font-medium mt-1">
                          {t("Pending request:")} {c.pendingRequest}
                        </p>
                      )}
                      <p className="text-[11px] text-faint mt-1">
                        {c.employee} • {formatDate(c.date)}
                      </p>
                    </div>
                    </div>
                    <StatusBadge
                      label={c.statusType === 'followup' ? t`Follow-up ${formatDate(c.followUpFullDate, false, c.followUpDate)}` : c.status}
                      variant={c.statusType === 'followup' ? 'followup' : c.status}
                    />
                  </div>
                ))
              )}
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 6: BILLING */}
      {visibleTab === 'billing' && (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-ink">{t("Invoices and payments")}</h3>
              <p className="mt-0.5 text-[13px] text-muted">
                {t`Total outstanding balance: ${formatMoney(clientData.outstandingAmount)}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={() => setShowLinks(true)}>
                <Link2 size={16} aria-hidden="true" />{t('Manage shared links')}
              </SecondaryButton>
              <PrimaryButton onClick={() => openModal('createInvoice', { clientId: client.id })}>
                <Plus className="w-4 h-4" /> {t("Create bill")}
              </PrimaryButton>
            </div>
            {showLinks && <Modal open title={t('Manage shared links')} subtitle={client.companyName} onClose={() => setShowLinks(false)}>
              <SharedLinkSettings key={client.id} clientId={client.id} />
            </Modal>}
          </div>
          {filterBar}
          <SelectableList rows={rows} kind="billing" describe={r => r.id + ' · ' + r.clientName + ' · ' + t(r.status)}
            tools={(selected) => {
              const issued = selected.filter((inv) => inv.status !== 'Draft');
              return issued.length > 0 && <DocumentTools documents={issued.map(invoiceDocument)} />;
            }}>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="cell-check"><SelectAllCheck /></th>
                    <th scope="col">{t("Invoice")}</th>
                    <th scope="col" className="hidden md:table-cell">{t("Service")}</th>
                    <th scope="col" className="hidden sm:table-cell">{t("Due date")}</th>
                    <th scope="col" className="cell-num hidden lg:table-cell">{t("Total")}</th>
                    <th scope="col" className="cell-num">{t("Balance")}</th>
                    <th scope="col" className="hidden sm:table-cell">{t("Status")}</th>
                    <th scope="col" className="cell-actions"><span className="sr-only">{t("Actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((inv) => (
                    <tr key={inv.id}>
                      <td className="cell-check"><RowCheck row={inv} /></td>
                      <td>
                        <p className="font-semibold text-ink">{inv.id}</p>
                        <p className="text-xs text-muted md:hidden">{t(inv.serviceName)}<span className="sm:hidden"> · {formatDate(inv.dueFullDate)}</span></p>
                        <StatusBadge label={inv.status} className="mt-1 sm:hidden" />
                      </td>
                      <td className="hidden md:table-cell">{t(inv.serviceName)}</td>
                      <td className="hidden sm:table-cell whitespace-nowrap tabular-nums">{formatDate(inv.dueFullDate)}</td>
                      <td className="cell-num hidden lg:table-cell">{formatMoney(inv.total)}</td>
                      <td className="cell-num font-semibold text-ink">{formatMoney(inv.balance)}</td>
                      <td className="hidden sm:table-cell"><StatusBadge label={inv.status} /></td>
                      <td className="cell-actions">
                        <button
                          type="button"
                          onClick={() => openModal('recordPayment', { invoiceId: inv.id })}
                          className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer"
                        >
                          {inv.balance > 0 ? t("Record payment") : t("View receipt")}
                        </button>
                        {inv.status !== 'Draft' && <ShareLinkButton iconOnly kind="invoice" basePath={`/invoices/${inv.id}/document`} number={inv.id} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {nothing}
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 7: USERS */}
      {visibleTab === 'users' && <ClientUsersTab client={client} />}
    </div>
  );
}
