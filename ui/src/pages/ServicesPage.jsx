import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { BriefcaseBusiness, CalendarClock, Hourglass, Inbox, Pencil, Plus, Repeat } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { dateLabel, timestampKey } from '../lib/dates';
import { ProgressSummary, ServiceProgressModal } from '../components/ui/ServiceProgress';
import TransferMenu from '../components/transfer/TransferMenu';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  KpiRow,
  SearchInput,
  FilterSelect,
  StatusBadge,
  AvatarMonogram,
  PersonChip,
  Modal,
  Card,
  Toolbar,
} from '../components/ui/Primitives';

function ServiceCatalogModal({ services, onClose, onAdd, onEdit }) {
  const { t } = useLanguage();
  return (
    <Modal open onClose={onClose} title={t("Service catalog")}
      subtitle={t`${services.length} service types configured`}>
      <ul className="divide-y divide-line-soft">
        {services.map((srv) => (
          <li key={srv.id} className="flex items-center gap-3 py-3">
            <AvatarMonogram initials={srv.code} bg={srv.badgeBg} text={srv.badgeText} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-ink">{t(srv.name)}</span>
              <span className="block text-xs text-muted">{t(srv.cycle)}</span>
            </span>
            <button type="button" aria-label={t`Edit service type: ${t(srv.name)}`} aria-haspopup="dialog"
              onClick={() => onEdit(srv)} className="shrink-0 rounded-lg p-2 text-muted hover:bg-tint">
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
          <span className="mb-1.5 block text-xs font-semibold text-body">{t('Reply to the client (optional)')}</span>
          <textarea className="min-h-24 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm outline-none focus:border-brand-border/40 focus:bg-surface"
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
      className="rounded-2xl border border-warning-line bg-warning-softer p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <Inbox size={19} aria-hidden="true" className="text-warning" />
        <h2 id="service-requests-heading" className="text-base font-semibold text-ink">
          {t`Service requests (${requests.length})`}
        </h2>
      </div>
      <ul className="divide-y divide-warning-line">
        {requests.map((item) => {
          const day = timestampKey(item.requestedAt);
          return (
            <li key={item.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-ink">{item.clientName} · {t(item.serviceName)}</p>
                <p className="text-xs text-muted">
                  {t`Requested by ${item.requestedBy}`}{day && <> · <time dateTime={day}>{formatDate(day, true, dateLabel(day))}</time></>}
                </p>
                {item.note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-body">{item.note}</p>}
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
    }).sort((left, right) => left.clientName.localeCompare(right.clientName) || t(left.serviceName).localeCompare(t(right.serviceName)));
  }, [engagements, search, selectedServiceId, t]);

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

      <KpiRow>
        <KpiCard
          icon={BriefcaseBusiness}
          label={t("Active services")}
          value={kpis.active}
          subtext={t(activeRole.permissions.clientsAll ? "Across all clients" : "Across your assigned clients")}
        />
        <KpiCard
          icon={Repeat}
          iconBg="bg-teal-soft"
          iconText="text-teal"
          label={t("Recurring services")}
          value={kpis.recurring}
          subtext={t("Monthly / annual cycles")}
        />
        <KpiCard
          icon={Hourglass}
          iconBg="bg-warning-soft"
          iconText="text-warning"
          label={t("Pending activation")}
          value={kpis.pending}
          subtext={t("Awaiting setup")}
          subtextColor="text-warning"
        />
        <KpiCard
          icon={CalendarClock}
          iconBg="bg-danger-soft"
          iconText="text-danger"
          label={t("Contracts expiring")}
          value={kpis.expiring}
          subtext={t("Within next 30 days")}
          subtextColor="text-danger"
        />
      </KpiRow>

      {canManageContracts && pendingRequests.length > 0 && (
        <ServiceRequestsPanel requests={pendingRequests} onDecline={setDeclining}
          onAssign={(request) => openModal('addService', { clientId: request.clientId, serviceId: request.serviceId, request })} />
      )}

      <Card className="overflow-hidden">
        <Toolbar summary={t`${filteredEngagements.length} services`}>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t("Search services")}
            className="sm:w-80"
          />
          <FilterSelect
            label="Filter by service type"
            value={selectedServiceId}
            onChange={setSelectedServiceId}
            options={[{ value: 'ALL', label: 'All service types' }, ...services.map((srv) => ({ value: srv.id, label: srv.name }))]}
            className="sm:w-56"
          />
        </Toolbar>

        <SelectableList rows={filteredEngagements} kind="engagements" describe={r => r.clientName + ' · ' + t(r.serviceName)}>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col" className="cell-check"><SelectAllCheck /></th>
                  <th scope="col">{t("Client")}</th>
                  <th scope="col" className="hidden md:table-cell">{t("Service")}</th>
                  <th scope="col" className="hidden lg:table-cell">{t("Agent")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Contract end")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Progress")}</th>
                  <th scope="col">{t("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredEngagements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-muted">
                      {t("No engagements found for this filter.")}
                    </td>
                  </tr>
                ) : (
                  filteredEngagements.map((eng) => (
                    <tr key={eng.id}>
                      <td className="cell-check"><RowCheck row={eng} /></td>
                      <td>
                        <button
                          type="button"
                          onClick={() => navigate(`/clients/${eng.clientId}`)}
                          className="text-sm font-semibold text-ink hover:text-brand-text hover:underline cursor-pointer text-left"
                        >
                          {eng.clientName}
                        </button>
                        <p className="text-xs text-muted md:hidden">
                          {t(eng.serviceShort)}<span className="sm:hidden"> · {formatDate(eng.contractEnd)}</span>
                        </p>
                        <button type="button" className="mt-1 w-full max-w-48 rounded-lg py-1 hover:bg-teal-soft sm:hidden"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`} onClick={() => setProgressId(eng.id)}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </button>
                      </td>
                      <td className="hidden md:table-cell">{t(eng.serviceShort)}</td>
                      <td className="hidden lg:table-cell">
                        {canManageContracts ? (
                          <button type="button" aria-haspopup="dialog"
                            aria-label={t`Change agents for ${eng.clientName} · ${t(eng.serviceName)}`}
                            onClick={() => openModal('editService', { engagement: eng })}
                            className="group -mx-2 flex w-full items-start gap-1.5 rounded-lg px-2 py-1 text-left hover:bg-brand-soft">
                            <OwnerNames names={eng.owners || [eng.owner]} />
                            <Pencil size={13} aria-hidden="true" className="mt-0.5 shrink-0 text-placeholder opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
                          </button>
                        ) : <OwnerNames names={eng.owners || [eng.owner]} />}
                      </td>
                      <td className="hidden sm:table-cell whitespace-nowrap">
                        <span className="tabular-nums">{formatDate(eng.contractEnd)}</span>
                        {eng.expiringSoon && eng.status !== 'Completed' && (
                          <span className="ml-2 rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger">
                            {t("Expiring")}
                          </span>
                        )}
                      </td>
                      <td className="hidden sm:table-cell">
                        <button type="button" className="w-full min-w-24 rounded-lg px-1 py-2 hover:bg-teal-soft"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`} onClick={() => setProgressId(eng.id)}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </button>
                      </td>
                      <td>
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
      </Card>
      {progressId && !progressEngagement && <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning-strong" role="status">{t("Service record not found.")}</p>}
      {declining && <DeclineRequestModal request={declining} onClose={() => setDeclining(null)} />}
      {catalogOpen && <ServiceCatalogModal services={services} onClose={() => setCatalogOpen(false)}
        onAdd={() => { setCatalogOpen(false); openModal('addServiceType'); }}
        onEdit={(service) => { setCatalogOpen(false); openModal('editServiceType', { service }); }} />}
      {progressEngagement && <ServiceProgressModal key={progressEngagement.id} engagement={progressEngagement} onClose={closeProgress} />}
    </div>
  );
}
