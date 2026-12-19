import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { MoreHorizontal, FileText, Upload, Download } from 'lucide-react';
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
  const { documents, services, openModal, updateDocument, downloadDocument, saving } = useCrm();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [outstandingOnly, setOutstandingOnly] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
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
        subtitle={t("Collect, review, and track outstanding documents by client and service.")}
        actions={
          <PrimaryButton onClick={() => openModal('uploadDocument')}>
            {t("Upload Document")}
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
            {outstandingOnly ? t("Showing Outstanding Only") : t("Filter Outstanding Only")}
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                <th className="py-3.5 px-6">{t("Client")}</th>
                <th className="py-3.5 px-4">{t("Service")}</th>
                <th className="py-3.5 px-4">{t("Required Document")}</th>
                <th className="py-3.5 px-4">{t("Received Date")}</th>
                <th className="py-3.5 px-4">{t("Status")}</th>
                <th className="py-3.5 px-6 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFF5]">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#766E84]">
                    {t("No document checklist items match your filter.")}
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#FAF9FC] transition-colors">
                    <td className="py-4 px-6">
                      <button
                        type="button"
                        onClick={() => navigate(`/clients/${doc.clientId}`)}
                        className="text-[13.5px] font-semibold text-[#1E1926] hover:text-[#401457] cursor-pointer text-left"
                      >
                        {doc.clientName}
                      </button>
                    </td>
                    <td className="py-4 px-4 text-[13px] text-[#5A5268]">
                      {t(doc.serviceName)}
                    </td>
                    <td className="py-4 px-4 text-[13.5px] font-medium text-[#2D2638]">
                      {doc.documentName}
                    </td>
                    <td className="py-4 px-4 text-[13px] text-[#5A5268]">
                      {formatDate(doc.receivedDate)}
                    </td>
                    <td className="py-4 px-4">
                      <StatusBadge label={doc.status} />
                    </td>
                    <td className="py-4 px-6 text-right relative">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setInspectId(doc.id)}
                          className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
                        >
                          {t("View")}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuId(openMenuId === doc.id ? null : doc.id)
                          }
                          className="p-1 rounded-lg text-[#766E84] hover:text-[#1E1926] hover:bg-[#F1EFF5] cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>

                      {openMenuId === doc.id && (
                        <div className="absolute right-6 top-11 w-44 bg-white rounded-xl border border-[#ECE9F1] shadow-xl py-1.5 z-20 text-left">
                          <button
                            type="button"
                            onClick={() => {
                              updateDocument(doc.id, { status: 'Received' });
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3.5 py-2 text-xs font-medium text-[#1E6F43] hover:bg-[#F8F7FA] cursor-pointer"
                          >
                            {t("Mark as Received")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateDocument(doc.id, { status: 'Pending' });
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3.5 py-2 text-xs font-medium text-[#9A6314] hover:bg-[#F8F7FA] cursor-pointer"
                          >
                            {t("Mark as Pending")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateDocument(doc.id, { status: 'Missing' });
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3.5 py-2 text-xs font-medium text-[#A42843] hover:bg-[#F8F7FA] cursor-pointer"
                          >
                            {t("Mark as Missing")}
                          </button>
                          <div className="my-1 border-t border-[#F1EFF5]" />

                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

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

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <SecondaryButton
                onClick={() => updateDocument(inspectDoc.id, { status: 'Missing' })}
              >
                {t("Mark Missing")}
              </SecondaryButton>
              <SecondaryButton
                onClick={() => updateDocument(inspectDoc.id, { status: 'Pending' })}
              >
                {t("Mark Pending")}
              </SecondaryButton>
              <PrimaryButton
                onClick={() => updateDocument(inspectDoc.id, { status: 'Received' })}
              >
                {t("Verify Received")}
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
