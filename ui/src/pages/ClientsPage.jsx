import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import {
  PageHeader,
  PrimaryButton,
  SearchInput,
  FilterSelect,
  StatusBadge,
  AvatarMonogram,
} from '../components/ui/Primitives';
import RowMenu from '../components/ui/RowMenu';
import TransferMenu from '../components/transfer/TransferMenu';

const PAGE_SIZE = 7;
const menuItem = 'w-full px-3.5 py-2 text-left text-xs font-medium text-[#1E1926] hover:bg-[#F8F7FA] cursor-pointer';

export default function ClientsPage() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const { clients, engagements, services, activeRole, openModal, updateClient, profileRequests } = useCrm();
  // Companies waiting for someone to review a change they asked for in the portal.
  const changeRequested = new Set(profileRequests.map((item) => item.clientId));

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const permissions = activeRole.permissions;
  // Without edit or service rights the menu would only repeat the row link.
  const hasRowActions = permissions.clientsEdit || permissions.contractsManage;
  const serviceNames = [...new Set([...services.map((s) => s.shortName), ...clients.map((client) => client.primaryService)].filter(Boolean))];

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      const matchesSearch =
        !q ||
        c.companyName.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const matchesService =
        serviceFilter === 'ALL' ||
        c.primaryService.toLowerCase() === serviceFilter.toLowerCase() ||
        engagements.some((engagement) => engagement.clientId === c.id && engagement.serviceShort === serviceFilter);

      return matchesSearch && matchesStatus && matchesService;
    });
  }, [clients, engagements, search, statusFilter, serviceFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedClients = filteredClients.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("Clients")}
        subtitle={t("Companies you work for, with their details and services.")}
        actions={
          <>
            <TransferMenu kind="clients" data={filteredClients} note={t('Exports the rows that match the current search and filters.')}
              canExport={permissions.reportsExport} canImport={permissions.clientsEdit} />
            {permissions.clientsEdit && <PrimaryButton onClick={() => openModal('newClient')}>{t("New client")}</PrimaryButton>}
          </>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] p-4 shadow-[0_1px_2px_rgba(25,12,42,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder={t("Search by company, ID, or contact...")}
            className="sm:w-80"
          />
          <FilterSelect
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All statuses' },
              { value: 'Active', label: 'Active' },
              { value: 'Pending', label: 'Pending' },
              { value: 'Inactive', label: 'Inactive' },
            ]}
            className="sm:w-40"
          />
          <FilterSelect
            value={serviceFilter}
            onChange={(val) => {
              setServiceFilter(val);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All services' },
              ...serviceNames.map((name) => ({ value: name, label: name })),
            ]}
            className="sm:w-44"
          />
        </div>
        <div className="text-xs font-medium text-[#766E84] shrink-0">
          {t`Showing ${filteredClients.length} client records`}
        </div>
      </div>

      {/* Clients Table Card */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] shadow-[0_1px_2px_rgba(25,12,42,0.03)] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#F1EFF5] flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("All clients")}</h2>
            <p className="text-xs text-[#766E84] mt-0.5">
              {t`${filteredClients.length} records`}
            </p>
          </div>
        </div>

        <SelectableList rows={filteredClients} kind="clients" describe={r => r.companyName + ' · ' + r.code}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                  <th scope="col" className="w-9" aria-label={t('Select')} />
                  <th className="py-3.5 pl-4 pr-3 sm:px-6">{t("Client")}</th>
                  <th className="hidden md:table-cell py-3.5 px-4">{t("Contact Person")}</th>
                  <th className="hidden lg:table-cell py-3.5 px-4">{t("Phone")}</th>
                  <th className="hidden sm:table-cell py-3.5 px-4">{t("Service")}</th>
                  <th className="py-3.5 px-3 sm:px-4">{t("Status")}</th>
                  <th className="hidden xl:table-cell py-3.5 px-4">{t("Last Activity")}</th>
                  {hasRowActions && <th className="py-3.5 pl-1 pr-3 sm:px-6 text-right"><span className="sr-only">{t("Actions")}</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {paginatedClients.length === 0 ? (
                  <tr>
                    <td colSpan={hasRowActions ? 8 : 7} className="py-10 text-center text-sm text-[#766E84]">
                      {t("No clients match your search or filters.")}
                    </td>
                  </tr>
                ) : (
                  paginatedClients.map((client) => (
                    <tr
                      key={client.id}
                      onClick={() => navigate(`/clients/${client.id}`)}
                      className="hover:bg-[#FAF9FC] transition-colors cursor-pointer group"
                    >
                      <td className="w-9 pl-4"><RowCheck row={client} /></td>
                      <td className="py-4 pl-4 pr-3 sm:px-6">
                        <div className="flex items-center gap-3">
                          <AvatarMonogram
                            initials={client.initials}
                            src={client.logo}
                            bg={client.avatarBg}
                            text={client.avatarText}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[#1E1926] group-hover:text-[#401457] transition-colors">
                              <Link to={`/clients/${client.id}`} onClick={(event) => event.stopPropagation()} className="hover:underline">{client.companyName}</Link>
                              {changeRequested.has(client.id) && <StatusBadge label="Update requested" variant="Pending" />}
                            </p>
                            <p className="text-xs text-[#8E869C]">{client.id}</p>
                            {client.primaryService && <p className="text-xs text-[#766E84] sm:hidden">{t(client.primaryService)}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell py-4 px-4 text-[13.5px] text-[#3E374B]">
                        {client.contactPerson}
                      </td>
                      <td className="hidden lg:table-cell py-4 px-4 text-[13.5px] text-[#5A5268] tabular-nums">
                        {client.phone}
                      </td>
                      <td className="hidden sm:table-cell py-4 px-4 text-[13.5px] text-[#3E374B]">
                        {t(client.primaryService)}
                      </td>
                      <td className="py-4 px-3 sm:px-4">
                        <StatusBadge label={client.status} />
                      </td>
                      <td className="hidden xl:table-cell py-4 px-4 text-[13px] text-[#5A5268] whitespace-nowrap">
                        {formatDate(client.lastActivity)}
                      </td>
                      {hasRowActions && <td
                        className="py-4 pl-1 pr-3 sm:px-6 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <RowMenu label={t`Actions for ${client.companyName}`}>
                          <button type="button" onClick={() => navigate(`/clients/${client.id}`)} className={menuItem}>
                            {t("Open")}
                          </button>
                          {permissions.clientsEdit && (
                            <button type="button" onClick={() => openModal('editClient', client)} className={menuItem}>
                              {t("Edit details")}
                            </button>
                          )}
                          {permissions.contractsManage && (
                            <button type="button" onClick={() => openModal('addService', { clientId: client.id })} className={menuItem}>
                              {t("Add service")}
                            </button>
                          )}
                          {permissions.clientsEdit && <>
                            <div className="my-1 border-t border-[#F1EFF5]" />
                            <button type="button" className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#401457] hover:bg-[#F8F5FB] cursor-pointer"
                              onClick={() => updateClient(client.id, { status: client.status === 'Active' ? 'Inactive' : 'Active' })}>
                              {t`Mark as ${t(client.status === 'Active' ? 'Inactive' : 'Active')}`}
                            </button>
                          </>}
                        </RowMenu>
                      </td>}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SelectableList>

        {/* Pagination Footer */}
        <div className="px-6 py-4 border-t border-[#F1EFF5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#766E84]">
          <div>
            {t`Showing ${filteredClients.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filteredClients.length)} of ${filteredClients.length} clients`}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg hover:bg-[#F5F4F8] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={`w-7 h-7 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  p === currentPage
                    ? 'bg-[#401457] text-white'
                    : 'text-[#5A5268] hover:bg-[#F5F4F8]'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg hover:bg-[#F5F4F8] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
