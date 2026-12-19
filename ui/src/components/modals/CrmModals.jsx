import { useLanguage } from '../../locales/language';
import { useState } from 'react';
import { dateKey, todayKey } from '../../lib/dates';
import { Upload, CheckCircle2 } from 'lucide-react';
import shalomLogo from '../../assets/logo.webp';
import { useCrm } from '../../context/CrmContext';
import { ACCESS_ROLES } from '../../data/accessRoles';
import { Modal, PrimaryButton, SecondaryButton, StatusSelect } from '../ui/Primitives';

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-[#F8F7FA] border border-[#E5E1ED] rounded-xl text-[#1E1926] placeholder-[#9B93AA] focus:bg-white focus:border-[#401457]/40 outline-none transition-all';
const labelClass = 'block text-xs font-semibold text-[#4E465C] mb-1.5';

function ClientFormModal({ isEdit }) {
  const { t } = useLanguage();
  const { modalState, closeModal, addClient, updateClient, services, staffUsers: users, saving } = useCrm();
  const existing = isEdit ? modalState.payload : null;

  const [form, setForm] = useState({
    companyName: existing?.companyName || '',
    registrationNumber: existing?.registrationNumber || '',
    businessType: existing?.businessType || 'Trading company',
    taxVatTin: existing?.taxVatTin || '',
    contactPerson: existing?.contactPerson || '',
    phone: existing?.phone || '',
    email: existing?.email || '',
    companyEmail: existing?.companyEmail || '',
    address: existing?.address || '',
    primaryService: existing?.primaryService || services[0]?.name || '',
    status: existing?.status || 'Active',
    assignedManager: existing?.assignedManager || users.find((user) => user.status === 'Active')?.name || '',
    notes: existing?.notes || '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.companyName.trim() || !form.contactPerson.trim()) return;
    const saved = isEdit ? await updateClient(existing.id, form) : await addClient(form);
    if (saved) closeModal();
  };

  return (
    <Modal
      open
      onClose={closeModal}
      title={isEdit ? t`Edit Profile — ${existing?.companyName}` : t("Register New Client")}
      subtitle={
        isEdit
          ? t("Update company registration, contact, and business details.")
          : t("Create a client profile and automatically initialize their service checklist.")
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="company-name-1">{t("Company Name *")}</label>
            <input id="company-name-1"
              required
              className={inputClass}
              placeholder="e.g., Khmer Sunrise Co., Ltd."
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="registration-number-2">{t("Registration Number *")}</label>
            <input id="registration-number-2"
              required
              className={inputClass}
              placeholder="e.g., 123456789"
              value={form.registrationNumber}
              onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="business-type-3">{t("Business Type")}</label>
            <input id="business-type-3"
              className={inputClass}
              placeholder="e.g., Trading company"
              value={form.businessType}
              onChange={(e) => setForm({ ...form, businessType: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="tax-vat-tin-4">{t("Tax / VAT TIN")}</label>
            <input id="tax-vat-tin-4"
              className={inputClass}
              placeholder="e.g., K001-123456789"
              value={form.taxVatTin}
              onChange={(e) => setForm({ ...form, taxVatTin: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="primary-contact-person-5">{t("Primary Contact Person *")}</label>
            <input id="primary-contact-person-5"
              required
              className={inputClass}
              placeholder="e.g., Dara Sok"
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="phone-number-6">{t("Phone Number *")}</label>
            <input id="phone-number-6"
              required
              className={inputClass}
              placeholder="e.g., 012 345 678"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="contact-email-7">{t("Contact Email *")}</label>
            <input id="contact-email-7"
              type="email"
              required
              className={inputClass}
              placeholder="contact@company.example"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="company-email-8">{t("Company Email")}</label>
            <input id="company-email-8"
              type="email"
              className={inputClass}
              placeholder="admin@company.example"
              value={form.companyEmail}
              onChange={(e) => setForm({ ...form, companyEmail: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="business-address-9">{t("Business Address")}</label>
          <input id="business-address-9"
            className={inputClass}
            placeholder={t("Street, Sangkat, Khan, City")}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {!isEdit && (
            <div>
              <label className={labelClass} htmlFor="initial-service-10">{t("Initial Service")}</label>
              <select id="initial-service-10"
                className={inputClass}
                value={form.primaryService}
                onChange={(e) => setForm({ ...form, primaryService: e.target.value })}
              >
                {services.map((s) => (
                  <option key={s.id} value={s.name}>
                    {t(s.name)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={labelClass} htmlFor="account-status-11">{t("Account Status")}</label>
            <select id="account-status-11"
              className={inputClass}
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="Active">{t("Active")}</option>
              <option value="Pending">{t("Pending")}</option>
              <option value="Inactive">{t("Inactive")}</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="account-owner-12">{t("Account Owner")}</label>
            <select id="account-owner-12"
              className={inputClass}
              value={form.assignedManager}
              onChange={(e) => setForm({ ...form, assignedManager: e.target.value })}
            >
              {users.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="business-registration-notes-13">{t("Business & Registration Notes")}</label>
          <textarea id="business-registration-notes-13"
            rows={2}
            className={inputClass}
            placeholder={t("Optional registration or compliance notes...")}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>
            {isEdit ? t("Save Changes") : t("Register Client")}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function ServiceTypeModal() {
  const { t } = useLanguage();
  const { modalState, addServiceType, updateServiceType, closeModal, saving } = useCrm();
  const service = modalState.payload?.service;
  const cycles = ['One-time', 'Recurring', 'Annual', 'Ongoing', 'As required'];

  async function submit(event) {
    event.preventDefault();
    const { name, cycle, defaultFee, documents } = Object.fromEntries(new FormData(event.currentTarget));
    const requiredDocs = documents.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const form = { name, cycle, defaultFee, requiredDocs };
    const saved = service ? await updateServiceType(service.id, form) : await addServiceType(form);
    if (saved) closeModal();
  }

  return (
    <Modal open onClose={closeModal} title={t(service ? 'Edit service type' : 'Add service type')}
      subtitle={service ? t('These defaults apply to new service assignments.') : undefined}>
      <form onSubmit={submit} className="space-y-4">
        <label className="auth-field">
          {t('Service name')}
          <input name="name" required maxLength={120} defaultValue={service?.name} disabled={saving} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="auth-field">
            {t('Service cycle')}
            <select name="cycle" defaultValue={service?.cycle ?? 'One-time'} disabled={saving}>
              {cycles.map((cycle) => <option key={cycle} value={cycle}>{t(cycle)}</option>)}
            </select>
          </label>
          <label className="auth-field">
            {t('Default fee (USD)')}
            <input name="defaultFee" type="number" min="0" max="999999.99" step="0.01" defaultValue={service?.defaultFee ?? 0} disabled={saving} />
          </label>
        </div>
        <label className="auth-field">
          {t('Document checklist')}
          <textarea name="documents" rows={4} maxLength={2420} defaultValue={service?.requiredDocs.join('\n')}
            disabled={saving} aria-describedby="service-checklist-help" />
          <span id="service-checklist-help" className="text-xs font-normal text-[#766E84]">{t('Optional. Enter one document per line.')}</span>
        </label>
        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal} disabled={saving}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t('Save service type')}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function AddServiceModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, services, staffUsers: users, activeUser, addEngagement, updateEngagement, saving } = useCrm();
  const presetClientId = modalState.payload?.clientId || clients[0]?.id || '';

  const existing = modalState.payload?.engagement;
  const ownerOptions = [...new Set([existing?.owner, activeUser.name, ...users.filter((user) => user.status === 'Active').map((user) => user.name)].filter(Boolean))];
  const [form, setForm] = useState({
    clientId: existing?.clientId || presetClientId,
    serviceId: existing?.serviceId || services[0]?.id || '',
    owner: existing?.owner || activeUser.name,
    contractStart: dateKey(existing?.contractStart) || todayKey(),
    contractEnd: existing ? dateKey(existing.contractEnd) : todayKey(365),
    status: existing?.status || 'Active',
    fee: existing?.fee || '',
    generateChecklist: true,
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const saved = existing ? await updateEngagement(existing.id, form) : await addEngagement(form);
    if (saved) closeModal();
  };

  return (
    <Modal
      open
      onClose={closeModal}
      title={existing ? t("Edit service engagement") : t("Assign service engagement")}
      subtitle={t("Attach a service from the Shalom catalog to a client and manage contract dates.")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="client-14">{t("Client *")}</label>
          <select id="client-14"
            className={inputClass}
            value={form.clientId}
            disabled={Boolean(existing)}
            onChange={(e) => setForm({ ...form, clientId: e.target.value })}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName} ({c.id})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass} htmlFor="service-type-15">{t("Service Type *")}</label>
          <select id="service-type-15"
            className={inputClass}
            value={form.serviceId}
            disabled={Boolean(existing)}
            onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {t(s.name)} ({t(s.cycle)})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="responsible-employee-16">{t("Responsible Employee")}</label>
            <select id="responsible-employee-16"
              className={inputClass}
              value={form.owner}
              onChange={(e) => setForm({ ...form, owner: e.target.value })}
            >
              {ownerOptions.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="engagement-status-17">{t("Engagement Status")}</label>
            <StatusSelect
              id="engagement-status-17"
              value={form.status}
              options={['Active', 'Pending', 'Completed']}
              disabled={saving}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="contract-start-date-18">{t("Contract Start Date")}</label>
            <input id="contract-start-date-18"
              type="date"
              className={inputClass}
              value={form.contractStart}
              onChange={(e) => setForm({ ...form, contractStart: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="contract-expiration-date-19">{t("Contract Expiration Date")}</label>
            <input id="contract-expiration-date-19"
              type="date"
              className={inputClass}
              value={form.contractEnd}
              onChange={(e) => setForm({ ...form, contractEnd: e.target.value })}
            />
          </div>
        </div>

        {existing && (
          <label className="block">
            <span className={labelClass}>{t("Service fee")}</span>
            <input className={inputClass} value={form.fee} onChange={(event) => setForm({ ...form, fee: event.target.value })} />
          </label>
        )}
        {!existing && <label className="flex items-center gap-2.5 text-xs font-medium text-[#2D2638] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={form.generateChecklist}
            onChange={(e) => setForm({ ...form, generateChecklist: e.target.checked })}
            className="rounded border-[#CFC7DC] text-[#401457] focus:ring-[#401457]"
          />
          {t("Auto-generate required document checklist for this service")}
        </label>}

        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{existing ? t("Save changes") : t("Add service")}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function UploadDocumentModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, services, addDocument, saving } = useCrm();
  const presetClientId = modalState.payload?.clientId || clients[0]?.id || '';

  const [form, setForm] = useState({
    clientId: presetClientId,
    serviceName: services[0]?.shortName || '',
    documentName: '',
    file: null,
    status: 'Received',
    receivedDate: todayKey(),
    dueDate: todayKey(7),
    notes: '',
  });

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setForm((prev) => ({
      ...prev,
      file: file || null,
      documentName: prev.documentName || file?.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ') || '',
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.documentName.trim()) return;
    if (await addDocument(form)) closeModal();
  };

  return (
    <Modal
      open
      onClose={closeModal}
      title={t("Upload Client Document")}
      subtitle={t("Store a document or add a required checklist item for a client service.")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="client-20">{t("Client *")}</label>
            <select id="client-20"
              className={inputClass}
              value={form.clientId}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="associated-service-21">{t("Associated Service *")}</label>
            <select id="associated-service-21"
              className={inputClass}
              value={form.serviceName}
              onChange={(e) => setForm({ ...form, serviceName: e.target.value })}
            >
              {services.map((s) => (
                <option key={s.id} value={s.shortName}>
                  {t(s.shortName)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="required-document-title-22">{t("Required Document Title *")}</label>
          <input id="required-document-title-22"
            required
            className={inputClass}
            placeholder="e.g., November VAT Sales Ledger"
            value={form.documentName}
            onChange={(e) => setForm({ ...form, documentName: e.target.value })}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="attach-file-optional-23">{t("Attach File (Optional)")}</label>
          <label className="flex items-center justify-center gap-2.5 px-4 py-4 rounded-xl border border-dashed border-[#CFC7DC] bg-[#F8F7FA] hover:bg-[#F3ECF8]/40 cursor-pointer transition-colors">
            <Upload className="w-4 h-4 text-[#401457]" />
            <span className="text-xs font-medium text-[#4E465C]">
              {form.file?.name || t("Choose a file up to 10 MB")}
            </span>
            <input type="file" aria-label={t("Attach file")} className="sr-only focus-visible:not-sr-only" onChange={handleFileChange} />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t("Document Status")}</label>
            <select id="attach-file-optional-23"
              className={inputClass}
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="Received">{t("Received")}</option>
              <option value="Pending">{t("Pending")}</option>
              <option value="Missing">{t("Missing")}</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="form-status-received-date-received-target-due-date-24">
              {form.status === 'Received' ? t("Date Received") : t("Target Due Date")}
            </label>
            <input id="form-status-received-date-received-target-due-date-24"
              type="date"
              className={inputClass}
              value={form.status === 'Received' ? form.receivedDate : form.dueDate}
              onChange={(e) =>
                form.status === 'Received'
                  ? setForm({ ...form, receivedDate: e.target.value })
                  : setForm({ ...form, dueDate: e.target.value })
              }
            />
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="verification-notes-25">{t("Verification Notes")}</label>
          <input id="verification-notes-25"
            className={inputClass}
            placeholder={t("Notes about completeness or missing pages...")}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t("Save Document")}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function CreateTaskModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, services, staffUsers: users, addTask, updateTask, saving } = useCrm();
  const presetClientId = modalState.payload?.clientId || clients[0]?.id || '';

  const existing = modalState.payload?.task;
  const [form, setForm] = useState({
    title: existing?.title || '',
    clientId: existing ? existing.clientId : presetClientId,
    serviceName: existing?.serviceName || services[0]?.name || '',
    assignee: existing?.assignee || users.find((user) => user.status === 'Active')?.name || '',
    dueDate: dateKey(existing?.dueFullDate) || todayKey(7),
    priority: existing?.priority || 'Normal',
    status: existing?.status || 'Not Started',
    notes: existing?.notes || '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const saved = existing ? await updateTask(existing.id, form) : await addTask(form);
    if (saved) closeModal();
  };

  return (
    <Modal
      open
      onClose={closeModal}
      title={existing ? t("Edit task") : t("Create task")}
      subtitle={t("Assign a deadline-tracked task to a responsible team member.")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="task-title-26">{t("Task Title *")}</label>
          <input id="task-title-26"
            required
            className={inputClass}
            placeholder="e.g., Prepare monthly VAT declaration"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="client-27">{t("Client")}</label>
            <select id="client-27"
              className={inputClass}
              value={form.clientId}
              disabled={Boolean(existing)}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="service-28">{t("Service")}</label>
            <select id="service-28"
              className={inputClass}
              value={form.serviceName}
              onChange={(e) => setForm({ ...form, serviceName: e.target.value })}
            >
              {services.map((s) => (
                <option key={s.id} value={s.name}>
                  {t(s.name)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="assign-to-29">{t("Assign To *")}</label>
            <select id="assign-to-29"
              className={inputClass}
              value={form.assignee}
              onChange={(e) => setForm({ ...form, assignee: e.target.value })}
            >
              {users.filter((user) => user.status === 'Active').map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="deadline-date-30">{t("Deadline Date")}</label>
            <input id="deadline-date-30"
              type="date"
              className={inputClass}
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="priority-31">{t("Priority")}</label>
            <StatusSelect id="priority-31"
              value={form.priority}
              options={['Normal', 'High']}
              disabled={saving}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="initial-status-32">{t("Initial Status")}</label>
            <StatusSelect id="initial-status-32"
              value={form.status}
              options={['Not Started', 'In Progress', 'Review', 'Completed']}
              disabled={saving}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="task-instructions-33">{t("Task Instructions")}</label>
          <textarea id="task-instructions-33"
            rows={2}
            className={inputClass}
            placeholder={t("Details or deliverables...")}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{existing ? t("Save task") : t("Create task")}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function LogInteractionModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, staffUsers: users, activeUser, addCommunication, saving } = useCrm();
  const presetClientId = modalState.payload?.clientId || clients[0]?.id || '';

  const [form, setForm] = useState({
    clientId: presetClientId,
    channel: 'Phone Call',
    employee: activeUser.name,
    summary: '',
    meetingNotes: '',
    pendingRequest: '',
    followUpDate: todayKey(1),
    statusType: 'followup',
    reminderEnabled: true,
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.summary.trim()) return;
    if (await addCommunication(form)) closeModal();
  };

  return (
    <Modal
      open
      onClose={closeModal}
      title={t("Log Client Interaction")}
      subtitle={t("Record meeting notes, pending client requests, and follow-up reminders.")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="client-34">{t("Client *")}</label>
            <select id="client-34"
              className={inputClass}
              value={form.clientId}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="channel-35">{t("Channel")}</label>
            <select id="channel-35"
              className={inputClass}
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value })}
            >
              <option value="Phone Call">{t("Phone Call")}</option>
              <option value="Email">{t("Email")}</option>
              <option value="Client Meeting">{t("Client Meeting")}</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="interaction-summary-36">{t("Interaction Summary *")}</label>
          <input id="interaction-summary-36"
            required
            className={inputClass}
            placeholder="e.g., Discussed annual MOC filing requirements"
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="meeting-notes-follow-up-requirements-37">{t("Meeting Notes & Follow-up Requirements")}</label>
          <textarea id="meeting-notes-follow-up-requirements-37"
            rows={2}
            className={inputClass}
            placeholder={t("Key discussion points and action items...")}
            value={form.meetingNotes}
            onChange={(e) => setForm({ ...form, meetingNotes: e.target.value })}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="pending-client-request-optional-38">{t("Pending Client Request (Optional)")}</label>
          <input id="pending-client-request-optional-38"
            className={inputClass}
            placeholder="e.g., Client to send signed resolution"
            value={form.pendingRequest}
            onChange={(e) => setForm({ ...form, pendingRequest: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass} htmlFor="status-39">{t("Status")}</label>
            <select id="status-39"
              className={inputClass}
              value={form.statusType}
              onChange={(e) => setForm({ ...form, statusType: e.target.value })}
            >
              <option value="followup">{t("Follow-up Needed")}</option>
              <option value="awaiting">{t("Awaiting Reply")}</option>
              <option value="completed">{t("Completed")}</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="follow-up-date-40">{t("Follow-up Date")}</label>
            <input id="follow-up-date-40"
              type="date"
              className={inputClass}
              required={form.statusType === 'followup' || form.reminderEnabled}
              value={form.followUpDate}
              onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="logged-by-41">{t("Logged By")}</label>
            <select id="logged-by-41"
              className={inputClass}
              value={form.employee}
              onChange={(e) => setForm({ ...form, employee: e.target.value })}
            >
              {(users.length ? users.filter((user) => user.status === 'Active') : [activeUser]).map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-[#2D2638] cursor-pointer">
          <input
            type="checkbox"
            checked={form.reminderEnabled}
            onChange={(e) => setForm({ ...form, reminderEnabled: e.target.checked })}
            className="rounded border-[#CFC7DC] text-[#401457]"
          />
          {t("Show a workspace reminder before the follow-up")}
        </label>

        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t("Log Interaction")}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function CreateInvoiceModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, services, addInvoice, saving } = useCrm();
  const presetClientId = modalState.payload?.clientId || clients[0]?.id || '';

  const [form, setForm] = useState({
    clientId: presetClientId,
    serviceName: services[0]?.name || '',
    total: '',
    dueDate: todayKey(15),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (await addInvoice(form)) closeModal();
  };

  return (
    <Modal
      open
      onClose={closeModal}
      title={t("Create Invoice")}
      subtitle={t("Issue a new service invoice and track payment collection.")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="client-42">{t("Client *")}</label>
          <select id="client-42"
            className={inputClass}
            value={form.clientId}
            onChange={(e) => setForm({ ...form, clientId: e.target.value })}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="service-description-43">{t("Service / Description *")}</label>
          <select id="service-description-43"
            className={inputClass}
            value={form.serviceName}
            onChange={(e) => setForm({ ...form, serviceName: e.target.value })}
          >
            {services.map((s) => (
              <option key={s.id} value={s.name}>
                {t(s.name)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="total-amount-usd-44">{t("Total Amount (USD) *")}</label>
            <input id="total-amount-usd-44"
              type="number"
              min="0.01"
              step="0.01"
              required
              className={inputClass}
              value={form.total}
              onChange={(e) => setForm({ ...form, total: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="due-date-45">{t("Due Date")}</label>
            <input id="due-date-45"
              type="date"
              className={inputClass}
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t("Issue Invoice")}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function RecordPaymentModal() {
  const { t, formatDate } = useLanguage();
  const { modalState, closeModal, invoices, recordPayment, saving } = useCrm();
  const inv = invoices.find((i) => i.id === modalState.payload?.invoiceId) || modalState.payload;

  const [amount, setAmount] = useState(inv?.balance || 0);
  const [method, setMethod] = useState('ABA Bank Transfer');
  const [date, setDate] = useState(todayKey());

  if (!inv) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (await recordPayment(inv.id, amount, method, date)) closeModal();
  };

  return (
    <Modal
      open
      onClose={closeModal}
      title={t`Invoice ${inv.id} — ${inv.clientName}`}
      subtitle={t`Issued ${formatDate(inv.issuedFullDate)} • Due ${formatDate(inv.dueFullDate)}`}
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#F1EFF5]">
          <div className="flex items-center gap-2.5">
            <img src={shalomLogo} alt="Shalom Solution Co., Ltd" className="w-9 h-9 object-contain" />
            <div>
              <p className="text-xs font-bold text-[#1E1926]">Shalom Solution Co., Ltd</p>
              <p className="text-[11px] text-[#766E84]">{t(inv.serviceName)}</p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#4F2170] bg-[#F3ECF8] px-2.5 py-1 rounded-full">
            {t(inv.status)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 bg-[#F8F7FA] p-4 rounded-xl border border-[#ECE9F1]">
          <div>
            <p className="text-[11px] text-[#766E84]">{t("Total")}</p>
            <p className="text-base font-bold text-[#1E1926]">${inv.total.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#766E84]">{t("Paid")}</p>
            <p className="text-base font-bold text-[#1E6F43]">${inv.paidAmount.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#766E84]">{t("Balance")}</p>
            <p className="text-base font-bold text-[#A42843]">${inv.balance.toLocaleString()}</p>
          </div>
        </div>

        {/* Payment History */}
        <div>
          <p className="text-xs font-semibold text-[#4E465C] mb-2">{t("Payment History")}</p>
          {inv.payments.length === 0 ? (
            <p className="text-xs text-[#8E869C] bg-[#F8F7FA] rounded-xl px-3.5 py-2.5">
              {t("No payments recorded yet.")}
            </p>
          ) : (
            <div className="space-y-2">
              {inv.payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-xs px-3.5 py-2.5 rounded-xl border border-[#ECE9F1]"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1E6F43]" />
                    <div>
                      <p className="font-semibold text-[#1E1926]">${p.amount.toLocaleString()}</p>
                      <p className="text-[#766E84]">
                        {t(p.method)} • {p.reference}
                      </p>
                    </div>
                  </div>
                  <span className="text-[#766E84] font-medium">{formatDate(p.date)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {inv.balance > 0 && (
          <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[#ECE9F1]">
            <p className="text-xs font-semibold text-[#1E1926]">{t("Record Payment")}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass} htmlFor="amount-usd-46">{t("Amount (USD)")}</label>
                <input id="amount-usd-46"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={inv.balance}
                  required
                  className={inputClass}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="payment-method-47">{t("Payment Method")}</label>
                <select id="payment-method-47"
                  className={inputClass}
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  <option value="ABA Bank Transfer">{t("ABA Bank Transfer")}</option>
                  <option value="ACLEDA Transfer">{t("ACLEDA Transfer")}</option>
                  <option value="Bank Wire">{t("Bank Wire")}</option>
                  <option value="Cash">{t("Cash")}</option>
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="payment-date-48">{t("Payment Date")}</label>
                <input id="payment-date-48"
                  type="date"
                  className={inputClass}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <SecondaryButton onClick={closeModal}>{t("Close")}</SecondaryButton>
              <PrimaryButton type="submit" disabled={saving}>{t("Record Payment")}</PrimaryButton>
            </div>
          </form>
        )}

        {inv.balance === 0 && (
          <div className="flex justify-end">
            <SecondaryButton onClick={closeModal}>{t("Close")}</SecondaryButton>
          </div>
        )}
      </div>
    </Modal>
  );
}

function MemberModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, inviteUser, updateUser, renewInvitation, clients, saving, notify, activeUser } = useCrm();
  const member = modalState.payload;
  const existing = member?.id;
  const [link, setLink] = useState('');
  const [form, setForm] = useState({
    name: member?.name || '',
    email: member?.email || '',
    department: member?.department || 'Tax & Compliance',
    role: member?.role || 'Agent',
    status: member?.status || 'Invited',
    customerClientId: member?.customerClientId || '',
    assignedClients: clients.filter((client) => [client.id, client.code, client.companyName].some(
      (value) => member?.assignedClients?.split(',').map((item) => item.trim()).includes(value)
    )).map((client) => client.id),
  });
  const ownAccount = member?.id === activeUser.id;
  const customer = form.role === 'User';
  const roleOptions = ACCESS_ROLES.filter((role) => (role.name === 'User') === (member?.role === 'User'));
  const setInvitation = (result) => {
    if (result?.token) setLink(`${window.location.origin}/registration?invite=${encodeURIComponent(result.token)}`);
  };
  const submit = async (event) => {
    event.preventDefault();
    const payload = { ...form, assignedClients: form.assignedClients.join(', ') };
    if (existing) {
      if (await updateUser(member.id, payload)) closeModal();
    } else {
      setInvitation(await inviteUser(payload));
    }
  };

  return (
    <Modal open onClose={closeModal} title={link ? t("Invitation ready") : existing ? t("Edit member access") : t("Invite workspace member")}>
      {link ? (
        <div className="space-y-4">
          <p className="text-sm text-[#665D74]">{t`Share this one-time link with ${form.email}. It expires after seven days.`}</p>
          <input readOnly value={link} className={inputClass} aria-label={t("Invitation link")} onFocus={(event) => event.target.select()} />
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={closeModal}>{t("Close")}</SecondaryButton>
            <PrimaryButton onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                notify(t("Invitation link copied."));
              } catch {
                notify(t("Select the invitation link and copy it."), 'info');
              }
            }}>{t("Copy link")}</PrimaryButton>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block"><span className={labelClass}>{t("Full name")}</span>
              <input className={inputClass} value={form.name} readOnly={Boolean(existing)} required onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </label>
            <label className="block"><span className={labelClass}>{t("Work email")}</span>
              <input className={inputClass} value={form.email} type="email" readOnly={Boolean(existing)} required onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </label>
            {!customer && <label className="block"><span className={labelClass}>{t("Department")}</span>
              <select className={inputClass} value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}>
                {[...new Set([form.department, 'Management', 'Tax & Compliance', 'Bookkeeping', 'Corporate Filing', 'Finance & Advisory', 'Operations', 'Client Services'])].map((name) => <option key={name} value={name}>{t(name)}</option>)}
              </select>
            </label>}
            <label className="block"><span className={labelClass}>{t("Access role")}</span>
              <select className={inputClass} disabled={ownAccount || Boolean(existing && customer)} value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
                {roleOptions.map((role) => <option key={role.id} value={role.name}>{t(role.name)}</option>)}
              </select>
            </label>
          </div>
          {customer && (
            <label className="block">
              <span className={labelClass}>{t('Client company')}</span>
              <select className={inputClass} required disabled={Boolean(existing)} value={form.customerClientId} onChange={(event) => setForm({ ...form, customerClientId: event.target.value })}>
                <option value="">{t('Select a client company')}</option>
                {clients.map((client) => <option key={client.id} value={client.id}>{client.companyName} · {client.code}</option>)}
              </select>
              <span className="mt-1.5 block text-xs text-[#766E84]">{t('This customer account can access the selected company’s portal.')}</span>
            </label>
          )}
          {['Agent', 'Finance Employee'].includes(form.role) && (
            <fieldset className="max-h-44 overflow-auto rounded-lg border border-[#E5E1ED] p-3 text-sm">
              <legend className="px-1 font-semibold">{t("Assigned clients")}</legend>
              {clients.map((client) => (
                <label key={client.id} className="flex items-center gap-2 py-1">
                  <input type="checkbox" checked={form.assignedClients.includes(client.id)} onChange={(event) => setForm({
                    ...form,
                    assignedClients: event.target.checked ? [...form.assignedClients, client.id] : form.assignedClients.filter((id) => id !== client.id),
                  })} />
                  {client.companyName}
                </label>
              ))}
            </fieldset>
          )}
          {existing && !ownAccount && (
            <label className="block"><span className={labelClass}>{t("Account status")}</span>
              <StatusSelect value={form.status} disabled={saving}
                options={['Active', 'Inactive', 'Invited'].filter((status) =>
                  status === 'Inactive' || status === member.status || member.status === 'Inactive')}
                onChange={(event) => setForm({ ...form, status: event.target.value })} />
            </label>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {member?.status === 'Invited' && (
              <SecondaryButton onClick={async () => setInvitation(await renewInvitation(member.id))}>{t("Generate new link")}</SecondaryButton>
            )}
            <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>{existing ? t("Save access") : t("Create invitation")}</PrimaryButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

const MODAL_PERMISSIONS = {
  newClient: 'clientsEdit',
  editClient: 'clientsEdit',
  addService: 'contractsManage',
  addServiceType: 'contractsManage',
  editServiceType: 'contractsManage',
  editService: 'contractsManage',
  uploadDocument: 'confidentialDocs',
  createTask: 'tasksAssign',
  editTask: 'tasksAssign',
  logInteraction: 'communicationsManage',
  createInvoice: 'billingManage',
  recordPayment: 'billingManage',
  inviteUser: 'userAdmin',
  editMember: 'userAdmin',
};

export function CrmModals() {
  const { modalState, activeRole } = useCrm();
  if (!activeRole?.permissions[MODAL_PERMISSIONS[modalState.type]]) return null;

  switch (modalState.type) {
    case 'newClient':
      return <ClientFormModal key="new-client" isEdit={false} />;
    case 'editClient':
      return <ClientFormModal key={modalState.payload?.id || 'edit-client'} isEdit />;
    case 'addService':
    case 'editService':
      return <AddServiceModal key={modalState.payload?.engagement?.id || modalState.payload?.clientId || 'add-service'} />;
    case 'addServiceType':
    case 'editServiceType':
      return <ServiceTypeModal key={modalState.payload?.service?.id ?? 'add-service-type'} />;
    case 'uploadDocument':
      return <UploadDocumentModal key={modalState.payload?.clientId || 'upload-doc'} />;
    case 'createTask':
    case 'editTask':
      return <CreateTaskModal key={modalState.payload?.task?.id || modalState.payload?.clientId || 'create-task'} />;
    case 'logInteraction':
      return <LogInteractionModal key={modalState.payload?.clientId || 'log-comm'} />;
    case 'createInvoice':
      return <CreateInvoiceModal key={modalState.payload?.clientId || 'create-inv'} />;
    case 'recordPayment':
      return <RecordPaymentModal key={modalState.payload?.invoiceId || 'record-pay'} />;
    case 'inviteUser':
    case 'editMember':
      return <MemberModal key={modalState.payload?.id || modalState.payload?.role || 'invite-user'} />;
    default:
      return null;
  }
}
