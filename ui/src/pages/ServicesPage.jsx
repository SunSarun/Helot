import { useLanguage } from '../locales/language';
import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Pencil } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { ProgressSummary, ServiceProgressModal } from '../components/ui/ServiceProgress';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  SearchInput,
  StatusBadge,
  AvatarMonogram,
} from '../components/ui/Primitives';

export default function ServicesPage() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const { engagements, services, openModal, activeRole } = useCrm();
  const canManageContracts = activeRole.permissions.contractsManage;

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
        e.owner.toLowerCase().includes(q);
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
        subtitle={t("Manage engagements, track service progress, and review contract dates.")}
        actions={canManageContracts && (
          <>
            <SecondaryButton onClick={() => openModal('addServiceType')}>{t("Add service type")}</SecondaryButton>
            <PrimaryButton onClick={() => openModal('addService')}>{t("Add Service")}</PrimaryButton>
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
          subtext={t("Across all clients")}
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

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Service Catalog */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Service catalog")}</h2>
              <p className="text-xs text-[#766E84] mt-0.5">
                {t`${services.length} service types configured`}
              </p>
            </div>
            {selectedServiceId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedServiceId('ALL')}
                className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
              >
                {t("Show all")}
              </button>
            )}
          </div>

          <div className="divide-y divide-[#F1EFF5]">
            {services.map((srv) => {
              const isSelected = selectedServiceId === srv.id;
              return (
                <div key={srv.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedServiceId(isSelected ? 'ALL' : srv.id)}
                    className={`flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors ${
                      isSelected ? 'bg-[#F8F5FB]' : 'hover:bg-[#FAF9FC]'
                    }`}
                  >
                    <AvatarMonogram initials={srv.code} bg={srv.badgeBg} text={srv.badgeText} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-[#1E1926]">{t(srv.name)}</span>
                      <span className="block text-xs text-[#766E84]">{t(srv.cycle)}</span>
                    </span>
                  </button>
                  {canManageContracts && <button type="button" aria-label={t`Edit service type: ${t(srv.name)}`}
                    aria-haspopup="dialog" onClick={() => openModal('editServiceType', { service: srv })}
                    className="shrink-0 rounded-lg p-2 text-[#665D74] hover:bg-[#F1EFF5]">
                    <Pencil size={16} aria-hidden="true" />
                  </button>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Client Service Engagements */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[17px] font-bold text-[#1E1926]">
                {selectedCatalogItem
                  ? t`${t(selectedCatalogItem.name)} engagements`
                  : t("Client service engagements")}
              </h2>
            </div>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("Search engagements")}
              className="sm:w-56"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                  <th className="py-3 pr-4">{t("Client")}</th>
                  <th className="py-3 px-4">{t("Service")}</th>
                  <th className="py-3 px-4">{t("Owner")}</th>
                  <th className="py-3 px-4">{t("Contract End")}</th>
                  <th className="py-3 px-4">{t("Progress")}</th>
                  <th className="py-3 pl-4">{t("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {filteredEngagements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-[#766E84]">
                      {t("No engagements found for this filter.")}
                    </td>
                  </tr>
                ) : (
                  filteredEngagements.map((eng) => (
                    <tr
                      key={eng.id}
                      className="hover:bg-[#FAF9FC] transition-colors"
                    >
                      <td className="py-3.5 pr-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/clients/${eng.clientId}`)}
                          className="text-[13.5px] font-semibold text-[#1E1926] hover:text-[#401457] cursor-pointer text-left"
                        >
                          {eng.clientName}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-[13px] text-[#5A5268]">
                        {t(eng.serviceShort)}
                      </td>
                      <td className="py-3.5 px-4 text-[13px] text-[#3E374B]">
                        {eng.owner}
                      </td>
                      <td className="py-3.5 px-4 text-[13px] text-[#5A5268] whitespace-nowrap">
                        <span>{formatDate(eng.contractEnd)}</span>
                        {eng.expiringSoon && eng.status !== 'Completed' && (
                          <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FCE9ED] text-[#A42843]">
                            {t("Expiring")}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <button type="button" className="w-full min-w-22 rounded-lg px-1 py-2 hover:bg-[#E6F4F2]"
                          aria-label={t`Track progress for ${eng.clientName} · ${t(eng.serviceName)}`} onClick={() => setProgressId(eng.id)}>
                          <ProgressSummary percent={eng.progress?.percent} />
                        </button>
                      </td>
                      <td className="py-3.5 pl-4">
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

          <div className="pt-4 mt-2 border-t border-[#F1EFF5] flex items-center justify-between text-xs text-[#8E869C]">
            <span>{t`Showing ${filteredEngagements.length} service engagements`}</span>
            
          </div>
        </div>
      </div>
      {progressId && !progressEngagement && <p className="rounded-lg bg-[#FDF4E3] p-3 text-sm text-[#76480D]" role="status">{t("Service record not found.")}</p>}
      {progressEngagement && <ServiceProgressModal key={progressEngagement.id} engagement={progressEngagement} onClose={closeProgress} />}
    </div>
  );
}
