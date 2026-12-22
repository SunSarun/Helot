import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CalendarClock, CircleAlert, CircleCheck, Clock3, FileText, Download } from 'lucide-react';
import DeleteAction from '../components/ui/DeleteAction';
import RowMenu from '../components/ui/RowMenu';
import { FileName, UploadField } from '../components/ui/UploadProgress';
import { useCrm } from '../context/CrmContext';
import { dueWithin } from '../lib/dates';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  KpiRow,
  SearchInput,
  FilterSelect,
  StatusBadge,
  Modal,
  Card,
  Toolbar,
  Pagination,
  PAGE_SIZE,
} from '../components/ui/Primitives';

// Within a client, what still has to come in goes first.
const STATUS_ORDER = { Missing: 0, Pending: 1, Received: 2 };

export default function DocumentsPage() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const { documents, services, openModal, updateDocument, downloadDocument, deleteRecord, activeRole, saving } = useCrm();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [outstandingOnly, setOutstandingOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [params, setParams] = useSearchParams();
  const [inspectId, setInspectId] = useState(params.get('record'));
  const inspectDoc = documents.find(({ id }) => id === inspectId);
  const serviceNames = [...new Set([...services.map((service) => service.shortName), ...documents.map((doc) => doc.serviceName)].filter(Boolean))];
  const closeDocument = () => {
    setInspectId(null);
    if (params.has('record')) setParams({}, { replace: true });
  };

  const kpis = useMemo(() => {
    const received = documents.filter((d) => d.status === 'Received').length;
    const pending = documents.filter((d) => d.status === 'Pending').length;
    const missingDocs = documents.filter((d) => d.status === 'Missing');
    const missingClients = new Set(missingDocs.map((d) => d.clientId)).size;
    const dueThisWeek = documents.filter((d) => d.status !== 'Received' && dueWithin(d.dueDate)).length;
    return {
      received,
      pending,
      missing: missingDocs.length,
      missingClients,
      dueThisWeek,
    };
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      const matchesSearch =
        !q ||
        d.documentName.toLowerCase().includes(q) ||
        d.clientName.toLowerCase().includes(q) ||
        d.serviceName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || d.status === statusFilter;
      const matchesService =
        serviceFilter === 'ALL' ||
        d.serviceName.toLowerCase().includes(serviceFilter.toLowerCase());
      const matchesOutstanding = !outstandingOnly || d.status !== 'Received';
      return matchesSearch && matchesStatus && matchesService && matchesOutstanding;
    }).sort((left, right) => left.clientName.localeCompare(right.clientName)
      || (STATUS_ORDER[left.status] ?? 3) - (STATUS_ORDER[right.status] ?? 3)
      || left.documentName.localeCompare(right.documentName));
  }, [documents, search, statusFilter, serviceFilter, outstandingOnly]);
  const pages = Math.max(1, Math.ceil(filteredDocs.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const shownDocs = filteredDocs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const filter = (set) => (value) => { set(value); setPage(1); };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Documents")}
        subtitle={t("Documents to collect from clients, and their uploads to check.")}
        actions={
          <PrimaryButton onClick={() => openModal('uploadDocument')}>
            {t("Add document")}
          </PrimaryButton>
        }
      />

      <KpiRow>
        <KpiCard
          icon={CircleCheck}
          iconBg="bg-success-soft"
          iconText="text-success"
          label={t("Documents received")}
          value={kpis.received}
          subtext={t("Verified & stored")}
          subtextColor="text-success"
        />
        <KpiCard
          icon={Clock3}
          iconBg="bg-warning-soft"
          iconText="text-warning"
          label={t("Pending review")}
          value={kpis.pending}
          subtext={t("Awaiting verification")}
          subtextColor="text-warning"
        />
        <KpiCard
          icon={CircleAlert}
          iconBg="bg-danger-soft"
          iconText="text-danger"
          label={t("Missing documents")}
          value={kpis.missing}
          subtext={t`Across ${kpis.missingClients} clients`}
          subtextColor="text-danger"
        />
        <KpiCard
          icon={CalendarClock}
          iconBg="bg-teal-soft"
          iconText="text-teal"
          label={t("Due this week")}
          value={kpis.dueThisWeek}
          subtext={t("Not yet received")}
        />
      </KpiRow>

      <Card className="overflow-hidden">
        <Toolbar summary={t`${filteredDocs.length} documents`}>
          <SearchInput
            value={search}
            onChange={filter(setSearch)}
            placeholder={t("Search document or client...")}
            className="sm:w-72"
          />
          <FilterSelect
            value={statusFilter}
            onChange={filter(setStatusFilter)}
            options={[
              { value: 'ALL', label: 'All statuses' },
              { value: 'Received', label: 'Received' },
              { value: 'Pending', label: 'Pending' },
              { value: 'Missing', label: 'Missing' },
            ]}
            className="sm:w-40"
          />
          <FilterSelect
            value={serviceFilter}
            onChange={filter(setServiceFilter)}
            options={[
              { value: 'ALL', label: 'All services' },
              ...serviceNames.map((name) => ({ value: name, label: name })),
            ]}
            className="sm:w-48"
          />
          {/* Missing and pending documents: everything not received yet. */}
          <button
            type="button"
            aria-pressed={outstandingOnly}
            onClick={() => { setOutstandingOnly((prev) => !prev); setPage(1); }}
            className={`h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors cursor-pointer ${
              outstandingOnly
                ? 'border-brand-line bg-brand-soft text-brand-text'
                : 'border-line bg-field text-body hover:border-line-strong'
            }`}
          >
            {t("Outstanding only")}
          </button>
        </Toolbar>

        <SelectableList rows={filteredDocs} kind="documents" describe={r => r.clientName + ' · ' + t(r.documentName)}>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col" className="cell-check"><SelectAllCheck /></th>
                  <th scope="col">{t("Client")}</th>
                  <th scope="col" className="hidden md:table-cell">{t("Document")}</th>
                  <th scope="col" className="hidden lg:table-cell">{t("Service")}</th>
                  <th scope="col" className="hidden xl:table-cell">{t("Received")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Status")}</th>
                  <th scope="col" className="cell-actions"><span className="sr-only">{t("Actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {shownDocs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-muted">
                      {t("No document checklist items match your filter.")}
                    </td>
                  </tr>
                ) : (
                  shownDocs.map((doc) => (
                    <tr key={doc.id}>
                      <td className="cell-check"><RowCheck row={doc} /></td>
                      <td>
                        <button
                          type="button"
                          onClick={() => navigate(`/clients/${doc.clientId}`)}
                          className="text-sm font-semibold text-ink hover:text-brand-text hover:underline cursor-pointer text-left"
                        >
                          {doc.clientName}
                        </button>
                        <p className="text-[13px] font-medium text-ink md:hidden">{doc.documentName}</p>
                        <p className="text-xs text-muted lg:hidden">{t(doc.serviceName)}</p>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:hidden">
                          <StatusBadge label={doc.status} />
                          {doc.clientSubmitted && doc.status !== 'Received' && <StatusBadge label="Client upload" variant="Submitted" />}
                        </span>
                      </td>
                      <td className="hidden md:table-cell font-medium text-ink">{doc.documentName}</td>
                      <td className="hidden lg:table-cell">{t(doc.serviceName)}</td>
                      <td className="hidden xl:table-cell whitespace-nowrap tabular-nums">{formatDate(doc.receivedDate)}</td>
                      <td className="hidden sm:table-cell">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <StatusBadge label={doc.status} />
                          {doc.clientSubmitted && doc.status !== 'Received' && <StatusBadge label="Client upload" variant="Submitted" />}
                        </span>
                      </td>
                      <td className="cell-actions">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectId(doc.id)}
                            className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer"
                          >
                            {t("View")}
                          </button>
                          <RowMenu label={t`Actions for ${doc.documentName}`} className="p-1">
                            {[['Received', 'Mark as Received', 'text-success'], ['Pending', 'Mark as Pending', 'text-warning'], ['Missing', 'Mark as Missing', 'text-danger']]
                              .map(([status, label, tone]) => (
                                <button key={status} type="button" onClick={() => updateDocument(doc.id, { status })}
                                  className={`w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-canvas cursor-pointer ${tone}`}>
                                  {t(label)}
                                </button>
                              ))}
                          </RowMenu>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SelectableList>
        <Pagination page={currentPage} pageSize={PAGE_SIZE} total={filteredDocs.length} onChange={setPage} />
      </Card>

      {/* Document Inspector Modal */}
      <Modal
        open={Boolean(inspectDoc)}
        onClose={closeDocument}
        title={inspectDoc?.documentName || t("Document details")}
        subtitle={
          inspectDoc ? `${inspectDoc.clientName} • ${t(inspectDoc.serviceName)}` : ''
        }
      >
        {inspectDoc && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-canvas border border-line flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-brand-soft text-brand-text flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  {inspectDoc.fileName
                    ? <FileName name={inspectDoc.fileName} className="text-sm font-semibold text-ink" />
                    : <p className="text-sm font-semibold text-ink">{t("No file attached yet")}</p>}
                  {!inspectDoc.hasAttachment && inspectDoc.fileName && <p className="text-xs text-muted">{t("Attachment unavailable")}</p>}
                  <p className="text-xs text-muted">
                    {inspectDoc.fileSize ? `${inspectDoc.fileSize} • ` : ''}
                    {t("Received:")} {formatDate(inspectDoc.receivedDate)}
                  </p>
                </div>
              </div>
              {inspectDoc.hasAttachment && <SecondaryButton onClick={() => downloadDocument(inspectDoc.id)}><Download size={15} /> {t("Download")}</SecondaryButton>}
            </div>

            <div className="text-xs space-y-2 text-body">
              <p>
                <strong>{t("Due date:")}</strong> {formatDate(inspectDoc.dueDate)}
              </p>
              <p>
                <strong>{t("Uploaded by:")}</strong> {inspectDoc.uploadedBy || t("Pending submission")}
              </p>
              <p>
                <strong>{t("Notes:")}</strong> {inspectDoc.notes || t("No notes recorded.")}
              </p>
            </div>

            <UploadField target={inspectDoc.id} hint={t("Attach / Replace File & Mark Received")} disabled={saving}
              aria-label={t("Attach or replace file")}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const input = event.target;
                await updateDocument(inspectDoc.id, { file, status: 'Received' });
                input.value = '';
              }} />

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              {activeRole?.permissions.recordsDelete && (
                <DeleteAction inline name={`${inspectDoc.clientName} · ${inspectDoc.documentName}`} className="mr-auto"
                  onDelete={async () => {
                    if (!await deleteRecord('documents', inspectDoc.id, 'Document deleted.')) return false;
                    setInspectId(null);
                    return true;
                  }} />
              )}
              <SecondaryButton
                onClick={() => updateDocument(inspectDoc.id, { status: 'Missing' })}
              >
                {t("Mark as missing")}
              </SecondaryButton>
              <SecondaryButton
                onClick={() => updateDocument(inspectDoc.id, { status: 'Pending' })}
              >
                {t("Mark as pending")}
              </SecondaryButton>
              <PrimaryButton
                onClick={() => updateDocument(inspectDoc.id, { status: 'Received' })}
              >
                {t("Mark as received")}
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
