import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { MoreHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  SearchInput,
  FilterSelect,
  StatusBadge,
  AvatarMonogram,
} from '../components/ui/Primitives';

const PAGE_SIZE = 7;

export default function ClientsPage() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const { clients, engagements, services, activeRole, openModal, updateClient, notify } = useCrm();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState(null);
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

  const handleExportCsv = () => {
    const headers = ['ID', 'Company Name', 'Registration No', 'Contact Person', 'Phone', 'Email', 'Primary Service', 'Status', 'Last Activity'];
    const rows = filteredClients.map((c) => [
      c.id,
      c.companyName,
      c.registrationNumber,
      c.contactPerson,
      c.phone,
      c.email,
      c.primaryService,
      c.status,
      c.lastActivity,
    ]);
    const cell = (value) => {
      const text = String(value ?? '');
      const safe = /^[=+@\-\t\r\n]/.test(text.trimStart()) ? `'${text}` : text;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const csv = [headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'shalom-clients-export.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(t`Exported ${filteredClients.length} client records to CSV.`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("Clients")}
        subtitle={t("Manage client profiles, contacts, and the relationship history.")}
        actions={
          <>
            <SecondaryButton onClick={handleExportCsv}>{t("Export")}</SecondaryButton>
            {activeRole.permissions.clientsEdit && <PrimaryButton onClick={() => openModal('newClient')}>{t("New Client")}</PrimaryButton>}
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                <th className="py-3.5 px-6">{t("Client")}</th>
                <th className="py-3.5 px-4">{t("Contact Person")}</th>
                <th className="py-3.5 px-4">{t("Phone")}</th>
                <th className="py-3.5 px-4">{t("Service")}</th>
                <th className="py-3.5 px-4">{t("Status")}</th>
                <th className="py-3.5 px-4">{t("Last Activity")}</th>
                <th className="py-3.5 px-6 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFF5]">
              {paginatedClients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#766E84]">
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
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <AvatarMonogram
                          initials={client.initials}
                          bg={client.avatarBg}
                          text={client.avatarText}
                          size="md"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#1E1926] group-hover:text-[#401457] transition-colors">
                            <Link to={`/clients/${client.id}`} onClick={(event) => event.stopPropagation()} className="hover:underline">{client.companyName}</Link>
                          </p>
                          <p className="text-xs text-[#8E869C]">{client.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-[13.5px] text-[#3E374B]">
                      {client.contactPerson}
                    </td>
                    <td className="py-4 px-4 text-[13.5px] text-[#5A5268] tabular-nums">
                      {client.phone}
                    </td>
                    <td className="py-4 px-4 text-[13.5px] text-[#3E374B]">
                      {t(client.primaryService)}
                    </td>
                    <td className="py-4 px-4">
                      <StatusBadge label={client.status} />
                    </td>
                    <td className="py-4 px-4 text-[13px] text-[#5A5268] whitespace-nowrap">
                      {formatDate(client.lastActivity)}
                    </td>
                    <td
                      className="py-4 px-6 text-right relative"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuId(openMenuId === client.id ? null : client.id)
                        }
                        className="p-1.5 rounded-lg text-[#766E84] hover:text-[#1E1926] hover:bg-[#F1EFF5] cursor-pointer"
                        aria-label={t("Client actions")}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {openMenuId === client.id && (
                        <div className="absolute right-6 top-12 w-44 bg-white rounded-xl border border-[#ECE9F1] shadow-xl py-1.5 z-20 text-left">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              navigate(`/clients/${client.id}`);
                            }}
                            className="w-full px-3.5 py-2 text-xs font-medium text-[#1E1926] hover:bg-[#F8F7FA] cursor-pointer"
                          >
                            {t("View Profile")}
                          </button>
                          {activeRole.permissions.clientsEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              openModal('editClient', client);
                            }}
                            className="w-full px-3.5 py-2 text-xs font-medium text-[#1E1926] hover:bg-[#F8F7FA] cursor-pointer"
                          >
                            {t("Edit Details")}
                          </button>
                          )}
                          {activeRole.permissions.contractsManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              openModal('addService', { clientId: client.id });
                            }}
                            className="w-full px-3.5 py-2 text-xs font-medium text-[#1E1926] hover:bg-[#F8F7FA] cursor-pointer"
                          >
                            {t("Assign Service")}
                          </button>
                          )}
                          {activeRole.permissions.clientsEdit && <>
                          <div className="my-1 border-t border-[#F1EFF5]" />
                          <button
                            type="button"
                            onClick={() => {
                              const nextStatus =
                                client.status === 'Active' ? 'Inactive' : 'Active';
                              updateClient(client.id, { status: nextStatus });
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3.5 py-2 text-xs font-medium text-[#401457] hover:bg-[#F8F5FB] cursor-pointer"
                          >
                            {t`Mark as ${t(client.status === 'Active' ? 'Inactive' : 'Active')}`}
                          </button>
                          </>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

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
