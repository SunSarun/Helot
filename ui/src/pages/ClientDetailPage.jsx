import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Plus, Lock, Users, Link2 } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import {
  Modal,
  SecondaryButton,
  PrimaryButton,
  KpiCard,
  StatusBadge,
  AvatarMonogram,
  PersonChip,
} from '../components/ui/Primitives';
import { ProgressSummary } from '../components/ui/ServiceProgress';
import { formatMoney } from '../lib/money';
import ReceiptLinkSettings from './ReceiptLinkSettings';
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
  const tabs = TABS.filter((tab) => !tab.access || activeRole.permissions[tab.access]);
  const [showLinks, setShowLinks] = useState(false);
  const [activeTab, setActiveTab] = useState(tabs.find((tab) => tab.id === params.get('tab'))?.id || 'overview');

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

  if (!client || !clientData) {
    return (
      <div className="bg-white rounded-2xl border border-[#ECE9F1] p-10 text-center">
        <p className="text-sm text-[#766E84]">{t("Client record not found.")}</p>
        <SecondaryButton className="mt-4" onClick={() => navigate('/clients')}>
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
  const visibleTab = tabs.some(({ id: tabId }) => tabId === activeTab) ? activeTab : 'overview';

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate('/clients')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#766E84] hover:text-[#401457] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t("All clients")}
        </button>
      </div>


      {/* Profile Header Card */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <AvatarMonogram
            initials={client.profileInitials || client.initials}
            src={client.logo}
            bg={client.avatarBg}
            text={client.avatarText}
            size="lg"
          />
          <div>
            <h1 className="text-xl font-bold text-[#1E1926]">{client.companyName}</h1>
            <p className="text-xs text-[#766E84] mt-0.5">
              {t("Client ID")} {client.code} • {client.businessType}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <StatusBadge label={client.status} />
              {clientData.agents.length > 0 && (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#766E84]">
                  {t(clientData.agents.length === 1 ? "Agent:" : "Agents:")}
                  {clientData.agents.map((name) => (
                    <span key={name} className="text-[#3E374B]"><PersonChip name={name} photo={photoByName[name]} /></span>
                  ))}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 md:gap-5">
          {/* Contact persons live in the Users tab; the header shows how many people can sign in. */}
          <button type="button" onClick={() => setActiveTab('users')}
            className="flex items-center gap-2.5 rounded-xl border border-[#ECE9F1] px-3.5 py-2 text-left transition-colors hover:border-[#D7CEE4] hover:bg-[#FAF9FC]">
            <Users className="h-4 w-4 shrink-0 text-[#4F2170]" aria-hidden="true" />
            <span className="text-xs">
              <span className="block font-semibold text-[#1E1926]">
                {activeLogins === 1 ? t('1 portal login') : t`${activeLogins} portal logins`}
              </span>
              {invitedLogins > 0 && <span className="block text-[#9A6314]">{invitedLogins === 1 ? t('1 invitation pending') : t`${invitedLogins} invitations pending`}</span>}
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
      <div className="border-b border-[#E5E1ED] flex items-center gap-6 overflow-x-auto px-1">
        {tabs.map((tab) => {
          const isActive = visibleTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-[13.5px] font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#401457] text-[#1E1926]'
                  : 'border-transparent text-[#766E84] hover:text-[#1E1926]'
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
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {activeRole.permissions.servicesManage && (
              <KpiCard
                code="SV"
                iconBg="bg-[#F3ECF8]"
                iconText="text-[#4F2170]"
                label={t("Active services")}
                value={clientData.activeServices}
                subtext={t`${clientData.recurringServices} recurring services`}
                onClick={() => setActiveTab('services')}
              />
            )}
            {activeRole.permissions.confidentialDocs && (
              <KpiCard
                code="DOC"
                iconBg="bg-[#FDF4E3]"
                iconText="text-[#9A6314]"
                label={t("Documents received")}
                value={`${clientData.receivedDocs} / ${clientData.totalDocs}`}
                subtext={t`${clientData.outstandingDocs} outstanding`}
                subtextColor="text-[#9A6314]"
                onClick={() => setActiveTab('documents')}
              />
            )}
            {activeRole.permissions.tasksManage && (
              <KpiCard
                code="TSK"
                iconBg="bg-[#E6F4F2]"
                iconText="text-[#0F6B66]"
                label={t("Open tasks")}
                value={clientData.openTasks}
                subtext={t`${clientData.highPriorityTasks} approaching deadline`}
                subtextColor="text-[#9A6314]"
                onClick={() => setActiveTab('tasks')}
              />
            )}
            {activeRole.permissions.billingManage && (
              <KpiCard
                code="$"
                iconBg="bg-[#FCE9ED]"
                iconText="text-[#A42843]"
                label={t("Outstanding")}
                value={formatMoney(clientData.outstandingAmount)}
                subtext={t`${clientData.unpaidCount} unpaid invoices`}
                subtextColor="text-[#A42843]"
                onClick={() => setActiveTab('billing')}
              />
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Company Information */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[16px] font-bold text-[#1E1926]">{t("Company information")}</h3>
                {!canViewConfidential && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9A6314] bg-[#FDF2DC] px-2.5 py-1 rounded-full">
                    <Lock className="w-3 h-3" /> {t("Restricted TIN")}
                  </span>
                )}
              </div>
              <dl className="space-y-3.5 text-[13px]">
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-[#766E84]">{t("Registration no.")}</dt>
                  <dd className="col-span-2 font-medium text-[#1E1926]">
                    {canViewConfidential ? (client.registrationNumber || '—') : t("Restricted")}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-[#766E84]">{t("Tax / VAT TIN")}</dt>
                  <dd className="col-span-2 font-medium text-[#1E1926]">
                    {canViewConfidential ? (client.taxVatTin || '—') : t("Restricted")}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-[#766E84]">{t("Business type")}</dt>
                  <dd className="col-span-2 font-medium text-[#1E1926]">{client.businessType}</dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-[#766E84]">{t("Address")}</dt>
                  <dd className="col-span-2 font-medium text-[#1E1926]">{client.address}</dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-[#766E84]">{t("Primary email")}</dt>
                  <dd className="col-span-2 font-medium text-[#1E1926]">
                    {client.companyEmail || client.email}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-[#766E84]">{t("Created on")}</dt>
                  <dd className="col-span-2 font-medium text-[#1E1926]">{formatDate(client.createdOn)}</dd>
                </div>
              </dl>
            </div>

            {activeRole.permissions.servicesManage && (
            <div className="lg:col-span-6 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[16px] font-bold text-[#1E1926]">{t("Service portfolio")}</h3>
                {canManageContracts && <button
                  type="button"
                  onClick={() => openModal('addService', { clientId: client.id })}
                  className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
                >
                  {t("+ New service")}
                </button>}
              </div>
              <div className="divide-y divide-[#F1EFF5]">
                {clientData.engagements.length === 0 ? (
                  <p className="text-xs text-[#766E84] py-4">{t("No services assigned yet.")}</p>
                ) : (
                  clientData.engagements.map((eng) => (
                    <div key={eng.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex-1">
                        <p className="text-[13.5px] font-semibold text-[#1E1926]">
                          {t(eng.serviceName)}
                        </p>
                        <p className="text-xs text-[#766E84] mt-0.5">{t(eng.cycleLabel)}</p>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Link to={`/services?progress=${encodeURIComponent(eng.id)}`} className="rounded-lg p-1 hover:bg-[#E6F4F2]"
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
          <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
            <h3 className="text-[16px] font-bold text-[#1E1926] mb-4">{t("Recent activity")}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#5A5268]">
              {recent.map((activity) => (
                <div key={activity.id}>
                  <span className="font-semibold text-[#1E1926]">{formatDate(activity.time)}</span> · {activity.text}
                </div>
              ))}
              {!recent.length && <p>{t("No recent activity to show.")}</p>}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SERVICES */}
      {visibleTab === 'services' && (
        <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-[16px] font-bold text-[#1E1926]">{t("Client Service History & Contracts")}</h3>
              <p className="text-xs text-[#766E84]">{t`All active, pending, and completed services for ${client.companyName}.`}</p>
            </div>
            {canManageContracts && <PrimaryButton onClick={() => openModal('addService', { clientId: client.id })}>
              <Plus className="w-4 h-4" /> {t("Add service")}
            </PrimaryButton>}
          </div>
          <SelectableList rows={clientData.engagements} kind="engagements" describe={r => r.clientName + ' · ' + t(r.serviceName)}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">
                    <th scope="col" className="w-9" aria-label={t('Select')} />
                    <th className="py-3 pr-3 sm:pr-4">{t("Service")}</th>
                    <th className="hidden md:table-cell py-3 px-4">{t("Cycle")}</th>
                    <th className="hidden lg:table-cell py-3 px-4">{t("Agent")}</th>
                    <th className="hidden xl:table-cell py-3 px-4">{t("Contract Start")}</th>
                    <th className="hidden sm:table-cell py-3 px-4">{t("Expiration")}</th>
                    <th className="py-3 px-2 sm:px-4">{t("Progress")}</th>
                    <th className="py-3 pl-2 sm:px-4">{t("Status")}</th>
                    {canManageContracts && <th className="hidden sm:table-cell py-3 pl-4 text-right">{t("Action")}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF5] text-sm">
                  {clientData.engagements.map((eng) => (
                    <tr key={eng.id}>
                      <td className="w-9 pl-4"><RowCheck row={eng} /></td>
                      <td className="py-3.5 pr-3 sm:pr-4">
                        <p className="font-semibold text-[#1E1926]">{t(eng.serviceName)}</p>
                        <p className="text-xs text-[#766E84] md:hidden">
                          {t(eng.cycleLabel)}<span className="sm:hidden"> · {formatDate(eng.contractEnd)}</span>
                        </p>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-xs text-[#5A5268]">{t(eng.cycleLabel)}</td>
                      <td className="hidden lg:table-cell py-3.5 px-4 text-xs text-[#3E374B]">
                        <span className="flex flex-col gap-1">
                          {(eng.owners?.length ? eng.owners : [eng.owner]).filter(Boolean).map((name) => (
                            <PersonChip key={name} name={name} photo={photoByName[name]} />
                          ))}
                        </span>
                      </td>
                      <td className="hidden xl:table-cell py-3.5 px-4 text-xs text-[#5A5268] whitespace-nowrap">{formatDate(eng.contractStart)}</td>
                      <td className="hidden sm:table-cell py-3.5 px-4 text-xs text-[#5A5268] whitespace-nowrap">{formatDate(eng.contractEnd)}</td>
                      <td className="py-3.5 px-2 sm:px-4">
                        <Link to={`/services?progress=${encodeURIComponent(eng.id)}`} className="block rounded-lg p-1 hover:bg-[#E6F4F2]"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </Link>
                      </td>
                      <td className="py-3.5 pl-2 sm:px-4">
                        <StatusBadge
                          label={eng.status}
                          actionLabel={canManageContracts ? t`Edit ${t(eng.serviceName)} for ${eng.clientName}` : undefined}
                          onClick={canManageContracts ? () => openModal('editService', { engagement: eng }) : undefined}
                        />
                      </td>
                      {canManageContracts && <td className="hidden sm:table-cell py-3.5 pl-4 text-right">
                        <button type="button" className="text-xs font-semibold text-[#401457] hover:underline"
                          onClick={() => openModal('editService', { engagement: eng })}>{t("Edit contract")}</button>
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 3: DOCUMENTS */}
      {visibleTab === 'documents' && (
        <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-[16px] font-bold text-[#1E1926]">{t("Required Document Checklist")}</h3>
              <p className="text-xs text-[#766E84]">
                {t`${clientData.receivedDocs} received, ${clientData.outstandingDocs} outstanding for ${client.companyName}.`}
              </p>
            </div>
            <PrimaryButton onClick={() => openModal('uploadDocument', { clientId: client.id })}>
              <Plus className="w-4 h-4" /> {t("Add document")}
            </PrimaryButton>
          </div>
          <SelectableList rows={clientData.documents} kind="documents" describe={r => r.clientName + ' · ' + t(r.documentName)}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">
                    <th scope="col" className="w-9" aria-label={t('Select')} />
                    <th className="py-3 pr-3 sm:pr-4">{t("Required Document")}</th>
                    <th className="hidden md:table-cell py-3 px-4">{t("Service")}</th>
                    <th className="hidden lg:table-cell py-3 px-4">{t("File")}</th>
                    <th className="hidden xl:table-cell py-3 px-4">{t("Received Date")}</th>
                    <th className="hidden sm:table-cell py-3 px-4">{t("Status")}</th>
                    <th className="py-3 pl-2 sm:pl-4 text-right">{t("Update")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF5] text-sm">
                  {clientData.documents.map((doc) => (
                    <tr key={doc.id}>
                      <td className="w-9 pl-4"><RowCheck row={doc} /></td>
                      <td className="py-3.5 pr-3 sm:pr-4">
                        <p className="font-semibold text-[#1E1926]">{doc.documentName}</p>
                        <p className="text-xs text-[#766E84] md:hidden">{t(doc.serviceName)}</p>
                        {doc.hasAttachment && (
                          <button type="button" className="break-all text-left text-xs text-[#401457] hover:underline lg:hidden" onClick={() => downloadDocument(doc.id)}>
                            {doc.fileName}
                          </button>
                        )}
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-xs text-[#5A5268]">{t(doc.serviceName)}</td>
                      <td className="hidden lg:table-cell py-3.5 px-4 text-xs text-[#5A5268]">{doc.hasAttachment ? (
                        <button type="button" className="text-[#401457] hover:underline" onClick={() => downloadDocument(doc.id)}>
                          {doc.fileName}
                        </button>
                      ) : doc.fileName || '—'}</td>
                      <td className="hidden xl:table-cell py-3.5 px-4 text-xs text-[#5A5268] whitespace-nowrap">{formatDate(doc.receivedDate)}</td>
                      <td className="hidden sm:table-cell py-3.5 px-4"><StatusBadge label={doc.status} /></td>
                      <td className="py-3.5 pl-2 sm:pl-4 text-right">
                        <select
                          aria-label={t`Status for ${doc.documentName}`}
                          value={doc.status}
                          onChange={(e) => updateDocument(doc.id, { status: e.target.value })}
                          className="text-xs border border-[#E5E1ED] rounded-lg px-2 py-1 bg-white text-[#2D2638]"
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
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 4: TASKS */}
      {visibleTab === 'tasks' && (
        <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-[16px] font-bold text-[#1E1926]">{t("Tasks")}</h3>
              <p className="text-xs text-[#766E84]">{t`Track employee responsibilities and deadlines for ${client.companyName}.`}</p>
            </div>
            {activeRole.permissions.tasksAssign && <PrimaryButton onClick={() => openModal('createTask', { clientId: client.id })}>
              <Plus className="w-4 h-4" /> {t("New task")}
            </PrimaryButton>}
          </div>
          <SelectableList rows={clientData.tasks} kind="tasks" describe={r => [r.title, r.clientName, t(r.status)].filter(Boolean).join(' · ')}>
            <div className="divide-y divide-[#F1EFF5]">
              {clientData.tasks.length === 0 ? (
                <p className="text-xs text-[#766E84] py-4">{t("No tasks assigned to this client.")}</p>
              ) : (
                clientData.tasks.map((task) => (
                  <div key={task.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <RowCheck row={task} />
                    <div>
                      <p className="text-sm font-semibold text-[#1E1926]">{task.title}</p>
                      <p className="text-xs text-[#766E84]">
                        {task.assignee} {t("• Due")} {formatDate(task.dueFullDate)} • {t(task.serviceName)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <StatusBadge label={task.isOverdue ? 'Overdue' : task.priority} />
                      <select
                        value={task.status}
                        onChange={(e) => updateTask(task.id, { status: e.target.value })}
                        className="text-xs border border-[#E5E1ED] rounded-lg px-2.5 py-1.5 bg-white text-[#2D2638]"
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
        <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-[16px] font-bold text-[#1E1926]">{t("Call & meeting notes")}</h3>
              <p className="text-xs text-[#766E84]">{t("What was discussed, what the client asked for, and when to follow up.")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link to={`/communications?view=chat&client=${encodeURIComponent(client.id)}`} className="text-sm font-semibold text-[#401457] hover:underline">
                {t("Client messages")}
              </Link>
              <PrimaryButton onClick={() => openModal('logInteraction', { clientId: client.id })}>
                <Plus className="w-4 h-4" /> {t("Add note")}
              </PrimaryButton>
            </div>
          </div>
          <SelectableList rows={clientData.communications} kind="communications" describe={r => r.clientName + ' · ' + r.summary}>
            <div className="divide-y divide-[#F1EFF5]">
              {clientData.communications.length === 0 ? (
                <p className="text-xs text-[#766E84] py-4">{t("No notes yet.")}</p>
              ) : (
                clientData.communications.map((c) => (
                  <div key={c.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <RowCheck row={c} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#1E1926]">{c.summary}</span>
                        <span className="text-[11px] font-medium text-[#766E84]">({c.channel})</span>
                      </div>
                      <p className="text-xs text-[#5A5268] mt-1">{c.meetingNotes}</p>
                      {c.pendingRequest && (
                        <p className="text-xs text-[#9A6314] font-medium mt-1">
                          {t("Pending request:")} {c.pendingRequest}
                        </p>
                      )}
                      <p className="text-[11px] text-[#8E869C] mt-1">
                        {c.employee} • {formatDate(c.date)}
                      </p>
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
        <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-[16px] font-bold text-[#1E1926]">{t("Invoices & Payments")}</h3>
              <p className="text-xs text-[#766E84]">
                {t`Total outstanding balance: ${formatMoney(clientData.outstandingAmount)}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={() => setShowLinks(true)}>
                <Link2 size={16} aria-hidden="true" />{t('Manage receipt links')}
              </SecondaryButton>
              <PrimaryButton onClick={() => openModal('createInvoice', { clientId: client.id })}>
                <Plus className="w-4 h-4" /> {t("Create bill")}
              </PrimaryButton>
            </div>
            {showLinks && <Modal open title={t('Manage receipt links')} subtitle={client.companyName} onClose={() => setShowLinks(false)}>
              <ReceiptLinkSettings key={client.id} clientId={client.id} />
            </Modal>}
          </div>
          <SelectableList rows={clientData.invoices} kind="billing" describe={r => r.id + ' · ' + r.clientName + ' · ' + t(r.status)}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">
                    <th scope="col" className="w-9" aria-label={t('Select')} />
                    <th className="py-3 pr-3 sm:pr-4">{t("Invoice")}</th>
                    <th className="hidden md:table-cell py-3 px-4">{t("Service")}</th>
                    <th className="hidden sm:table-cell py-3 px-4">{t("Due Date")}</th>
                    <th className="hidden lg:table-cell py-3 px-4 text-right">{t("Total")}</th>
                    <th className="py-3 px-2 sm:px-4 text-right">{t("Balance")}</th>
                    <th className="hidden sm:table-cell py-3 px-4">{t("Status")}</th>
                    <th className="py-3 pl-2 sm:pl-4 text-right">{t("Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF5] text-sm">
                  {clientData.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="w-9 pl-4"><RowCheck row={inv} /></td>
                      <td className="py-3.5 pr-3 sm:pr-4">
                        <p className="font-semibold text-[#1E1926]">{inv.id}</p>
                        <p className="text-xs text-[#766E84] md:hidden">{t(inv.serviceName)}<span className="sm:hidden"> · {formatDate(inv.dueFullDate)}</span></p>
                        <StatusBadge label={inv.status} className="mt-1 sm:hidden" />
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-xs text-[#5A5268]">{t(inv.serviceName)}</td>
                      <td className="hidden sm:table-cell py-3.5 px-4 text-xs text-[#5A5268] whitespace-nowrap">{formatDate(inv.dueFullDate)}</td>
                      <td className="hidden lg:table-cell py-3.5 px-4 text-right font-medium tabular-nums text-[#1E1926]">{formatMoney(inv.total)}</td>
                      <td className="py-3.5 px-2 sm:px-4 text-right font-semibold tabular-nums text-[#1E1926]">{formatMoney(inv.balance)}</td>
                      <td className="hidden sm:table-cell py-3.5 px-4"><StatusBadge label={inv.status} /></td>
                      <td className="py-3.5 pl-2 sm:pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => openModal('recordPayment', { invoiceId: inv.id })}
                          className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
                        >
                          {inv.balance > 0 ? t("Record payment") : t("View receipt")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SelectableList>
        </div>
      )}

      {/* TAB 7: USERS */}
      {visibleTab === 'users' && <ClientUsersTab client={client} />}
    </div>
  );
}
