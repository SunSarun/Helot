import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCrm } from '../context/CrmContext';
import {
  PageHeader,
  PrimaryButton,
  SearchInput,
  FilterSelect,
  StatusBadge,
  AvatarMonogram,
  Card,
  Toolbar,
  Pagination,
  PAGE_SIZE,
} from '../components/ui/Primitives';
import RowMenu from '../components/ui/RowMenu';
import TransferMenu from '../components/transfer/TransferMenu';

const menuItem = 'w-full px-3.5 py-2 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer';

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
    }).sort((left, right) => left.companyName.localeCompare(right.companyName));
  }, [clients, engagements, search, statusFilter, serviceFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedClients = filteredClients.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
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

      <Card className="overflow-hidden">
        <Toolbar summary={t`${filteredClients.length} clients`}>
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
            className="sm:w-48"
          />
        </Toolbar>

        <SelectableList rows={filteredClients} kind="clients" describe={r => r.companyName + ' · ' + r.code}>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col" className="cell-check"><SelectAllCheck /></th>
                  <th scope="col">{t("Client")}</th>
                  <th scope="col" className="hidden md:table-cell">{t("Contact person")}</th>
                  <th scope="col" className="hidden lg:table-cell">{t("Phone")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Service")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Status")}</th>
                  <th scope="col" className="hidden xl:table-cell">{t("Last activity")}</th>
                  {hasRowActions && <th scope="col" className="cell-actions"><span className="sr-only">{t("Actions")}</span></th>}
                </tr>
              </thead>
              <tbody>
                {paginatedClients.length === 0 ? (
                  <tr>
                    <td colSpan={hasRowActions ? 8 : 7} className="py-12 text-center text-sm text-muted">
                      {t("No clients match your search or filters.")}
                    </td>
                  </tr>
                ) : (
                  paginatedClients.map((client) => (
                    <tr
                      key={client.id}
                      onClick={() => navigate(`/clients/${client.id}`)}
                      className="group cursor-pointer"
                    >
                      <td className="cell-check"><RowCheck row={client} /></td>
                      <td>
                        <div className="flex items-center gap-3">
                          <AvatarMonogram
                            initials={client.initials}
                            src={client.logo}
                            bg={client.avatarBg}
                            text={client.avatarText}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink group-hover:text-brand-text transition-colors">
                              <Link to={`/clients/${client.id}`} onClick={(event) => event.stopPropagation()} className="hover:underline">{client.companyName}</Link>
                              {changeRequested.has(client.id) && <StatusBadge label="Update requested" variant="Pending" />}
                            </p>
                            <p className="text-xs text-muted tabular-nums">{client.code}</p>
                            {client.primaryService && <p className="text-xs text-muted sm:hidden">{t(client.primaryService)}</p>}
                            {/* Phones show the status here instead of in its own column. */}
                            <StatusBadge label={client.status} className="mt-1 sm:hidden" />
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell">{client.contactPerson || '—'}</td>
                      <td className="hidden lg:table-cell tabular-nums">{client.phone || '—'}</td>
                      <td className="hidden sm:table-cell">{t(client.primaryService) || '—'}</td>
                      <td className="hidden sm:table-cell"><StatusBadge label={client.status} /></td>
                      <td className="hidden xl:table-cell whitespace-nowrap">{formatDate(client.lastActivity)}</td>
                      {hasRowActions && <td className="cell-actions" onClick={(e) => e.stopPropagation()}>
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
                            <div className="my-1 border-t border-line-soft" />
                            <button type="button" className="w-full px-3.5 py-2 text-left text-xs font-medium text-brand-text hover:bg-brand-softer cursor-pointer"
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
        <Pagination page={currentPage} pageSize={PAGE_SIZE} total={filteredClients.length} onChange={setPage} />
      </Card>
    </div>
  );
}
