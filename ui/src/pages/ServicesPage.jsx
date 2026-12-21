import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Inbox, Pencil, Plus } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { dateLabel, timestampKey } from '../lib/dates';
import { ProgressSummary, ServiceProgressModal } from '../components/ui/ServiceProgress';
import TransferMenu from '../components/transfer/TransferMenu';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  SearchInput,
  StatusBadge,
  AvatarMonogram,
  PersonChip,
  Modal,
} from '../components/ui/Primitives';

function ServiceCatalogModal({ services, onClose, onAdd, onEdit }) {
  const { t } = useLanguage();
  return (
    <Modal open onClose={onClose} title={t("Service catalog")}
      subtitle={t`${services.length} service types configured`}>
      <ul className="divide-y divide-[#F1EFF5]">
        {services.map((srv) => (
          <li key={srv.id} className="flex items-center gap-3 py-3">
            <AvatarMonogram initials={srv.code} bg={srv.badgeBg} text={srv.badgeText} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-[#1E1926]">{t(srv.name)}</span>
              <span className="block text-xs text-[#766E84]">{t(srv.cycle)}</span>
            </span>
            <button type="button" aria-label={t`Edit service type: ${t(srv.name)}`} aria-haspopup="dialog"
              onClick={() => onEdit(srv)} className="shrink-0 rounded-lg p-2 text-[#665D74] hover:bg-[#F1EFF5]">
              <Pencil size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2.5 pt-4">
        <SecondaryButton onClick={onClose}>{t("Close")}</SecondaryButton>
        <PrimaryButton onClick={onAdd}><Plus size={15} aria-hidden="true" /> {t("Add service type")}</PrimaryButton>
      </div>
    </Modal>
  );
}

function DeclineRequestModal({ request, onClose }) {
  const { t } = useLanguage();
  const { declineServiceRequest, saving } = useCrm();
  const [reply, setReply] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    if (await declineServiceRequest(request.id, reply)) onClose();
  };
  return (
    <Modal open onClose={onClose} title={t('Decline request')}
      subtitle={t`${request.clientName} asked for ${t(request.serviceName)}.`}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[#4E465C]">{t('Reply to the client (optional)')}</span>
          <textarea className="min-h-24 w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3.5 py-2.5 text-sm outline-none focus:border-[#401457]/40 focus:bg-white"
            maxLength={2000} value={reply} onChange={(event) => setReply(event.target.value)} />
        </label>
        <div className="flex justify-end gap-2.5">
          <SecondaryButton onClick={onClose} disabled={saving}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t('Decline request')}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function ServiceRequestsPanel({ requests, onAssign, onDecline }) {
  const { t, formatDate } = useLanguage();
  return (
    <section aria-labelledby="service-requests-heading" id="service-requests"
      className="rounded-2xl border border-[#F0DDB4] bg-[#FFFBF3] p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <Inbox size={19} aria-hidden="true" className="text-[#9A6314]" />
        <h2 id="service-requests-heading" className="text-[17px] font-bold text-[#1E1926]">
          {t`Service requests (${requests.length})`}
        </h2>
      </div>
      <ul className="divide-y divide-[#F3E6CB]">
        {requests.map((item) => {
          const day = timestampKey(item.requestedAt);
          return (
            <li key={item.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-[#1E1926]">{item.clientName} · {t(item.serviceName)}</p>
                <p className="text-xs text-[#766E84]">
                  {t`Requested by ${item.requestedBy}`}{day && <> · <time dateTime={day}>{formatDate(day, true, dateLabel(day))}</time></>}
                </p>
                {item.note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#5A5268]">{item.note}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <SecondaryButton onClick={() => onDecline(item)} aria-label={t`Decline ${t(item.serviceName)} for ${item.clientName}`}>{t('Decline')}</SecondaryButton>
                <PrimaryButton onClick={() => onAssign(item)}>{t('Assign service')}</PrimaryButton>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function OwnerNames({ names }) {
  const { photoByName } = useCrm();
  return (
    <span className="flex flex-col gap-1 whitespace-nowrap">
      {names.filter(Boolean).map((name) => <PersonChip key={name} name={name} photo={photoByName[name]} />)}
    </span>
  );
}

export default function ServicesPage() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const { engagements, services, serviceRequests = [], openModal, activeRole } = useCrm();
  const pendingRequests = serviceRequests.filter((item) => item.status === 'Pending');
  const [declining, setDeclining] = useState(null);
  const canManageContracts = activeRole.permissions.contractsManage;
  const canExport = activeRole.permissions.reportsExport;

  const [params, setParams] = useSearchParams();
  const [progressId, setProgressId] = useState(params.get('progress') || (!canManageContracts ? params.get('record') : null));
  const linkedEngagement = engagements.find(({ id }) => id === params.get('record'));
  const progressEngagement = engagements.find(({ id }) => id === progressId);
  useEffect(() => {
    if (canManageContracts && linkedEngagement) {
      openModal('editService', { engagement: linkedEngagement });
      setParams({}, { replace: true });
    }
  }, [canManageContracts, linkedEngagement, openModal, setParams]);

  const [search, setSearch] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('ALL');
  const [catalogOpen, setCatalogOpen] = useState(false);

  const kpis = useMemo(() => {
    const active = engagements.filter((e) => e.status === 'Active').length;
    const recurring = engagements.filter(
      (e) => e.cycleLabel.includes('Recurring') || e.cycleLabel.includes('Annual') || e.cycleLabel.includes('Ongoing')
    ).length;
    const pending = engagements.filter((e) => e.status === 'Pending').length;
    const expiring = engagements.filter((e) => e.expiringSoon && e.status !== 'Completed').length;
    return { active, recurring, pending, expiring };
  }, [engagements]);

  const filteredEngagements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return engagements.filter((e) => {
      const matchesCatalog =
        selectedServiceId === 'ALL' || e.serviceId === selectedServiceId;
      const matchesSearch =
        !q ||
        e.clientName.toLowerCase().includes(q) ||
        e.serviceName.toLowerCase().includes(q) ||
        e.serviceShort.toLowerCase().includes(q) ||
        t(e.serviceName).toLowerCase().includes(q) ||
        t(e.serviceShort).toLowerCase().includes(q) ||
        (e.owners || [e.owner]).some((name) => name.toLowerCase().includes(q));
      return matchesCatalog && matchesSearch;
    });
  }, [engagements, search, selectedServiceId, t]);

  const selectedCatalogItem = services.find((s) => s.id === selectedServiceId);

  function closeProgress() {
    setProgressId(null);
    if (params.has('progress') || (!canManageContracts && params.has('record'))) {
      const next = new URLSearchParams(params);
      next.delete('progress');
      if (!canManageContracts) next.delete('record');
      setParams(next, { replace: true });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Services")}
        subtitle={t("Work you do for each client, with progress and contract dates.")}
        actions={(canExport || canManageContracts) && (
          <>
            <TransferMenu kind="engagements" data={filteredEngagements} note={t('Exports the rows that match the current search and filters.')}
              canExport={canExport} canImport={canManageContracts} />
            {canManageContracts && <SecondaryButton onClick={() => setCatalogOpen(true)} aria-haspopup="dialog">{t("Service catalog")}</SecondaryButton>}
            {canManageContracts && <PrimaryButton onClick={() => openModal('addService')}>{t("New service")}</PrimaryButton>}
          </>
        )}
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="SV"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Active engagements")}
          value={kpis.active}
          subtext={t(activeRole.permissions.clientsAll ? "Across all clients" : "Across your assigned clients")}
        />
        <KpiCard
          code="RC"
          iconBg="bg-[#E6F4F2]"
          iconText="text-[#0F6B66]"
          label={t("Recurring services")}
          value={kpis.recurring}
          subtext={t("Monthly / annual cycles")}
        />
        <KpiCard
          code="PA"
          iconBg="bg-[#FDF4E3]"
          iconText="text-[#9A6314]"
          label={t("Pending activation")}
          value={kpis.pending}
          subtext={t("Awaiting setup")}
          subtextColor="text-[#9A6314]"
        />
        <KpiCard
          code="EX"
          iconBg="bg-[#FCE9ED]"
          iconText="text-[#A42843]"
          label={t("Contracts expiring")}
          value={kpis.expiring}
          subtext={t("Within next 30 days")}
          subtextColor="text-[#A42843]"
        />
      </div>

      {canManageContracts && pendingRequests.length > 0 && (
        <ServiceRequestsPanel requests={pendingRequests} onDecline={setDeclining}
          onAssign={(request) => openModal('addService', { clientId: request.clientId, serviceId: request.serviceId, request })} />
      )}

      {/* Client Service Engagements */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[17px] font-bold text-[#1E1926]">
              {selectedCatalogItem
                ? t`${t(selectedCatalogItem.name)} engagements`
                : t("Client service engagements")}
            </h2>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select aria-label={t("Filter by service type")} value={selectedServiceId}
              onChange={(event) => setSelectedServiceId(event.target.value)}
              className="rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3 py-2 text-sm text-[#1E1926] outline-none focus:border-[#401457]/40 focus:bg-white sm:w-52">
              <option value="ALL">{t("All service types")}</option>
              {services.map((srv) => <option key={srv.id} value={srv.id}>{t(srv.name)}</option>)}
            </select>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("Search engagements")}
              className="sm:w-56"
            />
          </div>
        </div>

        <SelectableList rows={filteredEngagements} kind="engagements" describe={r => r.clientName + ' · ' + t(r.serviceName)}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                  <th scope="col" className="w-9" aria-label={t('Select')} />
                  <th className="py-3 pr-3 sm:pr-4">{t("Client")}</th>
                  <th className="hidden md:table-cell py-3 px-4">{t("Service")}</th>
                  <th className="hidden lg:table-cell py-3 px-4">{t("Agent")}</th>
                  <th className="hidden sm:table-cell py-3 px-4">{t("Contract End")}</th>
                  <th className="hidden sm:table-cell py-3 px-4">{t("Progress")}</th>
                  <th className="py-3 pl-2 sm:pl-4">{t("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {filteredEngagements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-[#766E84]">
                      {t("No engagements found for this filter.")}
                    </td>
                  </tr>
                ) : (
                  filteredEngagements.map((eng) => (
                    <tr
                      key={eng.id}
                      className="hover:bg-[#FAF9FC] transition-colors"
                    >
                      <td className="w-9 pl-4"><RowCheck row={eng} /></td>
                      <td className="py-3.5 pr-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/clients/${eng.clientId}`)}
                          className="text-[13.5px] font-semibold text-[#1E1926] hover:text-[#401457] cursor-pointer text-left"
                        >
                          {eng.clientName}
                        </button>
                        <p className="text-xs text-[#766E84] md:hidden">
                          {t(eng.serviceShort)}<span className="sm:hidden"> · {formatDate(eng.contractEnd)}</span>
                        </p>
                        <button type="button" className="mt-1 w-full max-w-48 rounded-lg py-1 hover:bg-[#E6F4F2] sm:hidden"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`} onClick={() => setProgressId(eng.id)}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </button>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-[13px] text-[#5A5268]">
                        {t(eng.serviceShort)}
                      </td>
                      <td className="hidden lg:table-cell py-3.5 px-4 text-[13px] text-[#3E374B]">
                        {canManageContracts ? (
                          <button type="button" aria-haspopup="dialog"
                            aria-label={t`Change agents for ${eng.clientName} · ${t(eng.serviceName)}`}
                            onClick={() => openModal('editService', { engagement: eng })}
                            className="group -mx-2 flex w-full items-start gap-1.5 rounded-lg px-2 py-1 text-left hover:bg-[#F3ECF8]">
                            <OwnerNames names={eng.owners || [eng.owner]} />
                            <Pencil size={13} aria-hidden="true" className="mt-0.5 shrink-0 text-[#9B93AA] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
                          </button>
                        ) : <OwnerNames names={eng.owners || [eng.owner]} />}
                      </td>
                      <td className="hidden sm:table-cell py-3.5 px-4 text-[13px] text-[#5A5268] whitespace-nowrap">
                        <span>{formatDate(eng.contractEnd)}</span>
                        {eng.expiringSoon && eng.status !== 'Completed' && (
                          <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FCE9ED] text-[#A42843]">
                            {t("Expiring")}
                          </span>
                        )}
                      </td>
                      <td className="hidden sm:table-cell py-3.5 px-4">
                        <button type="button" className="w-full min-w-22 rounded-lg px-1 py-2 hover:bg-[#E6F4F2]"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`} onClick={() => setProgressId(eng.id)}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </button>
                      </td>
                      <td className="py-3.5 pl-2 sm:pl-4">
                        <StatusBadge
                          label={eng.status}
                          actionLabel={canManageContracts ? t`Edit ${t(eng.serviceName)} for ${eng.clientName}` : undefined}
                          onClick={canManageContracts ? () => openModal('editService', { engagement: eng }) : undefined}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SelectableList>

        <div className="pt-4 mt-2 border-t border-[#F1EFF5] flex items-center justify-between text-xs text-[#8E869C]">
          <span>{t`Showing ${filteredEngagements.length} service engagements`}</span>
        </div>
      </div>
      {progressId && !progressEngagement && <p className="rounded-lg bg-[#FDF4E3] p-3 text-sm text-[#76480D]" role="status">{t("Service record not found.")}</p>}
      {declining && <DeclineRequestModal request={declining} onClose={() => setDeclining(null)} />}
      {catalogOpen && <ServiceCatalogModal services={services} onClose={() => setCatalogOpen(false)}
        onAdd={() => { setCatalogOpen(false); openModal('addServiceType'); }}
        onEdit={(service) => { setCatalogOpen(false); openModal('editServiceType', { service }); }} />}
      {progressEngagement && <ServiceProgressModal key={progressEngagement.id} engagement={progressEngagement} onClose={closeProgress} />}
    </div>
  );
}
