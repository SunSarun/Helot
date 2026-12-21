import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { FileText, Upload, Download } from 'lucide-react';
import DeleteAction from '../components/ui/DeleteAction';
import RowMenu from '../components/ui/RowMenu';
import { useCrm } from '../context/CrmContext';
import { dueWithin } from '../lib/dates';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  SearchInput,
  FilterSelect,
  StatusBadge,
  Modal,
} from '../components/ui/Primitives';

export default function DocumentsPage() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const { documents, services, openModal, updateDocument, downloadDocument, deleteRecord, activeRole, saving } = useCrm();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [outstandingOnly, setOutstandingOnly] = useState(false);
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
    });
  }, [documents, search, statusFilter, serviceFilter, outstandingOnly]);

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

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="OK"
          iconBg="bg-[#E6F4EC]"
          iconText="text-[#1E6F43]"
          label={t("Documents received")}
          value={kpis.received}
          subtext={t("Verified & stored")}
          subtextColor="text-[#1E6F43]"
        />
        <KpiCard
          code="RV"
          iconBg="bg-[#FDF4E3]"
          iconText="text-[#9A6314]"
          label={t("Pending review")}
          value={kpis.pending}
          subtext={t("Awaiting verification")}
          subtextColor="text-[#9A6314]"
        />
        <KpiCard
          code="!"
          iconBg="bg-[#FCE9ED]"
          iconText="text-[#A42843]"
          label={t("Missing documents")}
          value={kpis.missing}
          subtext={t`Across ${kpis.missingClients} clients`}
          subtextColor="text-[#A42843]"
        />
        <KpiCard
          code="WK"
          iconBg="bg-[#E6F4F2]"
          iconText="text-[#0F6B66]"
          label={t("Outstanding total")}
          value={kpis.dueThisWeek}
          subtext={t("Required for active services")}
          subtextColor="text-[#0F6B66]"
        />
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] p-4 shadow-[0_1px_2px_rgba(25,12,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t("Search document or client...")}
            className="sm:w-72"
          />
          <FilterSelect
            value={statusFilter}
            onChange={setStatusFilter}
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
            onChange={setServiceFilter}
            options={[
              { value: 'ALL', label: 'All services' },
              ...serviceNames.map((name) => ({ value: name, label: name })),
            ]}
            className="sm:w-44"
          />
          <button
            type="button"
            onClick={() => setOutstandingOnly((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              outstandingOnly
                ? 'bg-[#FCE9ED] border-[#F4C4CF] text-[#A42843]'
                : 'bg-white border-[#E5E1ED] text-[#5A5268] hover:bg-[#F8F7FA]'
            }`}
          >
            {outstandingOnly ? t("Showing missing only") : t("Missing only")}
          </button>
        </div>
        <span className="text-xs font-medium text-[#766E84] shrink-0">
          {t`${filteredDocs.length} documents`}
        </span>
      </div>

      {/* Document Checklist Table */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] shadow-[0_1px_2px_rgba(25,12,42,0.03)] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#F1EFF5]">
          <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Document checklist")}</h2>
          <p className="text-xs text-[#766E84] mt-0.5">
            {t("Required files associated with active client services")}
          </p>
        </div>

        <SelectableList rows={filteredDocs} kind="documents" describe={r => r.clientName + ' · ' + t(r.documentName)}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                  <th scope="col" className="w-9" aria-label={t('Select')} />
                  <th className="py-3.5 pl-4 pr-3 sm:px-6">{t("Client")}</th>
                  <th className="hidden lg:table-cell py-3.5 px-4">{t("Service")}</th>
                  <th className="hidden md:table-cell py-3.5 px-4">{t("Required Document")}</th>
                  <th className="hidden xl:table-cell py-3.5 px-4">{t("Received Date")}</th>
                  <th className="hidden sm:table-cell py-3.5 px-4">{t("Status")}</th>
                  <th className="py-3.5 pl-2 pr-4 sm:px-6 text-right"><span className="sr-only">{t("Actions")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#766E84]">
                      {t("No document checklist items match your filter.")}
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-[#FAF9FC] transition-colors">
                      <td className="w-9 pl-4"><RowCheck row={doc} /></td>
                      <td className="py-4 pl-4 pr-3 sm:px-6">
                        <button
                          type="button"
                          onClick={() => navigate(`/clients/${doc.clientId}`)}
                          className="text-[13.5px] font-semibold text-[#1E1926] hover:text-[#401457] cursor-pointer text-left"
                        >
                          {doc.clientName}
                        </button>
                        <p className="text-[13px] font-medium text-[#2D2638] md:hidden">{doc.documentName}</p>
                        <p className="text-xs text-[#766E84] lg:hidden">{t(doc.serviceName)}</p>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:hidden">
                          <StatusBadge label={doc.status} />
                          {doc.clientSubmitted && doc.status !== 'Received' && <StatusBadge label="Client upload" variant="Submitted" />}
                        </span>
                      </td>
                      <td className="hidden lg:table-cell py-4 px-4 text-[13px] text-[#5A5268]">
                        {t(doc.serviceName)}
                      </td>
                      <td className="hidden md:table-cell py-4 px-4 text-[13.5px] font-medium text-[#2D2638]">
                        {doc.documentName}
                      </td>
                      <td className="hidden xl:table-cell py-4 px-4 text-[13px] text-[#5A5268] whitespace-nowrap">
                        {formatDate(doc.receivedDate)}
                      </td>
                      <td className="hidden sm:table-cell py-4 px-4">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <StatusBadge label={doc.status} />
                          {doc.clientSubmitted && doc.status !== 'Received' && <StatusBadge label="Client upload" variant="Submitted" />}
                        </span>
                      </td>
                      <td className="py-4 pl-2 pr-4 sm:px-6 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setInspectId(doc.id)}
                            className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
                          >
                            {t("View")}
                          </button>
                          <RowMenu label={t`Actions for ${doc.documentName}`} className="p-1">
                            {[['Received', 'Mark as Received', 'text-[#1E6F43]'], ['Pending', 'Mark as Pending', 'text-[#9A6314]'], ['Missing', 'Mark as Missing', 'text-[#A42843]']]
                              .map(([status, label, tone]) => (
                                <button key={status} type="button" onClick={() => updateDocument(doc.id, { status })}
                                  className={`w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-[#F8F7FA] cursor-pointer ${tone}`}>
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

      </div>

      {/* Document Inspector Modal */}
      <Modal
        open={Boolean(inspectDoc)}
        onClose={closeDocument}
        title={inspectDoc?.documentName || t("Document Details")}
        subtitle={
          inspectDoc ? `${inspectDoc.clientName} • ${t(inspectDoc.serviceName)}` : ''
        }
      >
        {inspectDoc && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#F8F7FA] border border-[#ECE9F1] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#F3ECF8] text-[#4F2170] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1E1926] truncate">
                    {inspectDoc.fileName || t("No file attached yet")}
                  </p>
                  {!inspectDoc.hasAttachment && inspectDoc.fileName && <p className="text-xs text-[#665D74]">{t("Attachment unavailable")}</p>}
                  <p className="text-xs text-[#766E84]">
                    {inspectDoc.fileSize ? `${inspectDoc.fileSize} • ` : ''}
                    {t("Received:")} {formatDate(inspectDoc.receivedDate)}
                  </p>
                </div>
              </div>
              {inspectDoc.hasAttachment && <SecondaryButton onClick={() => downloadDocument(inspectDoc.id)}><Download size={15} /> {t("Download")}</SecondaryButton>}
            </div>

            <div className="text-xs space-y-2 text-[#4E465C]">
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

            <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-[#CFC7DC] bg-[#F8F7FA] hover:bg-[#F3ECF8]/40 cursor-pointer text-xs font-semibold text-[#401457]">
              <Upload className="w-4 h-4" />
              {t("Attach / Replace File & Mark Received")}
              <input
                type="file"
                disabled={saving}
                aria-label={t("Attach or replace file")}
                className="sr-only focus-visible:not-sr-only"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  const input = event.target;
                  await updateDocument(inspectDoc.id, { file, status: 'Received' });
                  input.value = '';
                }}
              />
            </label>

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
