import { languages, useLanguage } from '../../locales/language';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { dateKey, todayKey } from '../../lib/dates';
import { Eye, EyeOff, X } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { ACCESS_ROLES } from '../../data/accessRoles';
import { ADDRESS_FIELDS, CONTACT_FIELDS, WORK_FIELDS } from '../../data/profileFields';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { Modal, PrimaryButton, SecondaryButton, StatusSelect } from '../ui/Primitives';
import DeleteAction from '../ui/DeleteAction';
import LogoPicker from '../ui/LogoPicker';
import PhotoPicker from '../ui/PhotoPicker';
import { UploadField } from '../ui/UploadProgress';
import { CombinedPaymentModal, CreateBillModal, RecordPaymentModal } from './BillingModals';
import MemberTwoStep from './MemberTwoStep';

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-xl text-ink placeholder-placeholder focus:bg-surface focus:border-brand-border/40 outline-none transition-all';
const labelClass = 'block text-xs font-semibold text-body mb-1.5';
const sectionClass = 'border-t border-line pt-4 text-sm font-semibold text-ink';
const hintClass = 'mt-1.5 text-xs text-muted empty:hidden';

function ClientFormModal({ isEdit }) {
  const { t } = useLanguage();
  const { modalState, closeModal, addClient, updateClient, updateClientLogo, deleteRecord, activeRole, services, staffUsers: users, saving, clients } = useCrm();
  const existing = isEdit ? modalState.payload : null;
  // The logo saves on its own, so read it from the live record rather than the snapshot that opened the window.
  const live = isEdit ? clients.find((client) => client.id === existing.id) || existing : null;
  const navigate = useNavigate();
  const location = useLocation();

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
      title={isEdit ? t`Edit ${existing?.companyName}` : t("New client")}
      subtitle={
        isEdit
          ? t("Change the company, contact and business details.")
          : t("Add a company. Its first service and document checklist start right away.")
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {isEdit && (
          <div className="border-b border-line pb-4">
            <LogoPicker initials={live.profileInitials || live.initials} logo={live.logo} bg={live.avatarBg} text={live.avatarText}
              disabled={saving} onChange={(file) => updateClientLogo(live.id, file)} />
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="company-name-1">{t("Company Name *")}</label>
            <input id="company-name-1"
              required
              className={inputClass}
              placeholder={t('e.g. Khmer Sunrise Co., Ltd.')}
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="registration-number-2">{t("Registration Number *")}</label>
            <input id="registration-number-2"
              required
              className={inputClass}
              placeholder={t('e.g. 123456789')}
              value={form.registrationNumber}
              onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="business-type-3">{t("Business type")}</label>
            <input id="business-type-3"
              className={inputClass}
              placeholder={t('e.g. Trading company')}
              value={form.businessType}
              onChange={(e) => setForm({ ...form, businessType: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="tax-vat-tin-4">{t("Tax / VAT TIN")}</label>
            <input id="tax-vat-tin-4"
              className={inputClass}
              placeholder={t('e.g. K001-123456789')}
              value={form.taxVatTin}
              onChange={(e) => setForm({ ...form, taxVatTin: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="primary-contact-person-5">{t("Primary Contact Person *")}</label>
            <input id="primary-contact-person-5"
              required
              className={inputClass}
              placeholder={t('e.g. Dara Sok')}
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="phone-number-6">{t("Phone Number *")}</label>
            <input id="phone-number-6"
              required
              className={inputClass}
              placeholder={t('e.g. 012 345 678')}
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
            <label className={labelClass} htmlFor="company-email-8">{t("Company email")}</label>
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
          <label className={labelClass} htmlFor="business-address-9">{t("Business address")}</label>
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
              <label className={labelClass} htmlFor="initial-service-10">{t("Initial service")}</label>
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
            <label className={labelClass} htmlFor="account-status-11">{t("Account status")}</label>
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
            <label className={labelClass} htmlFor="client-agent">{t("Agent")}</label>
            <select id="client-agent"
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

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          {isEdit && activeRole?.permissions.recordsDelete && (
            <DeleteAction inline name={existing.companyName} className="mr-auto"
              message={t('The client disappears from the workspace with its services, documents, tasks, invoices and messages, and its portal users lose access. The data stays in the database.')}
              onDelete={async () => {
                if (!await deleteRecord('clients', existing.id, 'Client deleted.')) return false;
                closeModal();
                if (location.pathname.startsWith('/clients/')) navigate('/clients');
                return true;
              }} />
          )}
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>
            {isEdit ? t("Save changes") : t("Add client")}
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
          <span id="service-checklist-help" className="text-xs font-normal text-muted">{t('Optional. Enter one document per line.')}</span>
        </label>
        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal} disabled={saving}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t('Save service type')}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

const MAX_OWNERS = 10;

function OwnerPicker({ owners, options, onChange, disabled }) {
  const { t } = useLanguage();
  const available = options.filter((name) => !owners.includes(name));
  return (
    <fieldset disabled={disabled}>
      <legend className={labelClass}>{t("Agents")}</legend>
      <ul className="flex flex-wrap gap-2" aria-label={t("Agents")}>
        {owners.map((name) => (
          <li key={name} className="inline-flex items-center gap-1 rounded-full border border-line bg-brand-soft py-1 pl-3 pr-1 text-xs font-semibold text-brand-text">
            {name}
            <button type="button" aria-label={t`Remove agent ${name}`} disabled={owners.length === 1}
              onClick={() => onChange(owners.filter((owner) => owner !== name))}
              className="rounded-full p-1 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40">
              <X size={12} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {available.length > 0 && owners.length < MAX_OWNERS && (
        <select aria-label={t("Add agent")} className={`${inputClass} mt-2`} value=""
          onChange={(event) => event.target.value && onChange([...owners, event.target.value])}>
          <option value="">{t("Add agent")}</option>
          {available.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      )}
    </fieldset>
  );
}

function AddServiceModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, services, staffUsers: users, activeUser, activeRole, addEngagement, updateEngagement, deleteRecord, saving } = useCrm();
  const presetClientId = modalState.payload?.clientId || clients[0]?.id || '';

  const existing = modalState.payload?.engagement;
  const request = modalState.payload?.request;
  const ownerOptions = [...new Set([...(existing?.owners || []), activeUser.name, ...users.filter((user) => user.status === 'Active').map((user) => user.name)].filter(Boolean))];
  const [form, setForm] = useState({
    clientId: existing?.clientId || presetClientId,
    serviceId: existing?.serviceId || modalState.payload?.serviceId || services[0]?.id || '',
    owners: existing?.owners?.length ? existing.owners : [activeUser.name],
    contractStart: dateKey(existing?.contractStart) || todayKey(),
    contractEnd: existing ? dateKey(existing.contractEnd) : todayKey(365),
    status: existing?.status || 'Active',
    fee: existing?.fee || '',
    generateChecklist: true,
    ...(request ? { requestId: request.id, requestResponse: '' } : {}),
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
      title={existing ? t("Edit service") : request ? t("Assign requested service") : t("New service")}
      subtitle={t("Choose a service for a client and set its contract dates.")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {request && (
          <p className="rounded-xl bg-warning-softer px-4 py-3 text-sm text-body">
            <span className="font-semibold text-ink">{t`Requested by ${request.requestedBy}`}</span>
            {request.note && <span className="mt-1 block whitespace-pre-wrap break-words">{request.note}</span>}
          </p>
        )}
        <div>
          <label className={labelClass} htmlFor="client-14">{t("Client *")}</label>
          <select id="client-14"
            className={inputClass}
            value={form.clientId}
            disabled={Boolean(existing || request)}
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

        <OwnerPicker owners={form.owners} options={ownerOptions} disabled={saving}
          onChange={(owners) => setForm({ ...form, owners })} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="engagement-status-17">{t("Service status")}</label>
            <StatusSelect
              id="engagement-status-17"
              value={form.status}
              options={['Active', 'Pending', 'Completed']}
              disabled={saving}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="contract-start-date-18">{t("Contract start date")}</label>
            <input id="contract-start-date-18"
              type="date"
              className={inputClass}
              value={form.contractStart}
              onChange={(e) => setForm({ ...form, contractStart: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="contract-expiration-date-19">{t("Contract end date")}</label>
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
        {!existing && <label className="flex items-center gap-2.5 text-xs font-medium text-ink cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={form.generateChecklist}
            onChange={(e) => setForm({ ...form, generateChecklist: e.target.checked })}
            className="rounded border-line-strong text-brand-text focus:ring-brand-border"
          />
          {t("Auto-generate required document checklist for this service")}
        </label>}
        {request && (
          <label className="block">
            <span className={labelClass}>{t("Reply to the client (optional)")}</span>
            <textarea className={`${inputClass} min-h-20`} maxLength={2000} value={form.requestResponse}
              onChange={(event) => setForm({ ...form, requestResponse: event.target.value })} />
          </label>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          {existing && activeRole?.permissions.recordsDelete && (
            <DeleteAction inline name={`${existing.clientName} · ${existing.serviceName}`} className="mr-auto"
              onDelete={async () => {
                if (!await deleteRecord('engagements', existing.id, 'Service deleted.')) return false;
                closeModal();
                return true;
              }} />
          )}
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
      title={t("Add a document")}
      subtitle={t("Upload a client’s document, or list one you still need from them.")}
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
            placeholder={t('e.g. November VAT sales ledger')}
            value={form.documentName}
            onChange={(e) => setForm({ ...form, documentName: e.target.value })}
          />
        </div>

        <div>
          <p className={labelClass}>{t("Attach File (Optional)")}</p>
          <UploadField target="document-form" name={form.file?.name} hint={t("Choose a file up to 1 GB")}
            aria-label={t("Attach file")} onChange={handleFileChange} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass} htmlFor="document-status-23">{t("Document status")}</label>
            <select id="document-status-23"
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
              {form.status === 'Received' ? t("Date received") : t("Due date")}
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
          <label className={labelClass} htmlFor="verification-notes-25">{t("Verification notes")}</label>
          <input id="verification-notes-25"
            className={inputClass}
            placeholder={t("Notes about completeness or missing pages...")}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t("Save document")}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function CreateTaskModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, clients, services, staffUsers: users, addTask, updateTask, deleteRecord, activeRole, saving } = useCrm();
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
      title={existing ? t("Edit task") : t("New task")}
      subtitle={t("Give someone a piece of work and a deadline.")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="task-title-26">{t("Task Title *")}</label>
          <input id="task-title-26"
            required
            className={inputClass}
            placeholder={t('e.g. Prepare monthly VAT declaration')}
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
            <label className={labelClass} htmlFor="deadline-date-30">{t("Deadline")}</label>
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
            <label className={labelClass} htmlFor="initial-status-32">{t("Initial status")}</label>
            <StatusSelect id="initial-status-32"
              value={form.status}
              options={['Not Started', 'In Progress', 'Review', 'Completed']}
              disabled={saving}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="task-instructions-33">{t("Task instructions")}</label>
          <textarea id="task-instructions-33"
            rows={2}
            className={inputClass}
            placeholder={t("Details or deliverables...")}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          {existing && activeRole?.permissions.recordsDelete && (
            <DeleteAction inline name={existing.title} className="mr-auto"
              onDelete={async () => {
                if (!await deleteRecord('tasks', existing.id, 'Task deleted.')) return false;
                closeModal();
                return true;
              }} />
          )}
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
      title={t("Add a call or meeting note")}
      subtitle={t("Write down what was discussed, what the client asked for, and when to follow up.")}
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
          <label className={labelClass} htmlFor="interaction-summary-36">{t("Summary *")}</label>
          <input id="interaction-summary-36"
            required
            className={inputClass}
            placeholder={t('e.g. Discussed annual MOC filing requirements')}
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
            placeholder={t('e.g. Client to send signed resolution')}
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
              <option value="awaiting">{t("Awaiting reply")}</option>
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
            <label className={labelClass} htmlFor="logged-by-41">{t("Logged by")}</label>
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

        <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={form.reminderEnabled}
            onChange={(e) => setForm({ ...form, reminderEnabled: e.target.checked })}
            className="rounded border-line-strong text-brand-text"
          />
          {t("Show a workspace reminder before the follow-up")}
        </label>

        <div className="flex justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t("Save note")}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

// Invites someone, or edits everything about their account: picture, profile, preferences and password, then their access.
function MemberModal() {
  const { t } = useLanguage();
  const { modalState, closeModal, inviteUser, updateUser, updateUserPhoto, renewInvitation, deleteRecord, clients, users, saving, notify, activeUser } = useCrm();
  const member = modalState.payload;
  const existing = member?.id;
  const [link, setLink] = useState('');
  // The profile and preferences are not in the member list, so they load when the window opens.
  const account = useWorkspaceData(existing ? `/users/${encodeURIComponent(member.id)}` : null);
  const saved = account.data?.user.details;
  const [details, setDetails] = useState({});
  const [password, setPassword] = useState({ next: '', current: '', shown: false });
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
  // The picture and two-step sign-in save on their own, so they come from the live record.
  const live = users.find((user) => user.id === member?.id);
  const customer = form.role === 'User';
  const roleOptions = ACCESS_ROLES.filter((role) => (role.name === 'User') === (member?.role === 'User'));
  const setInvitation = (result) => {
    if (result?.token) setLink(`${window.location.origin}/registration?invite=${encodeURIComponent(result.token)}`);
  };
  const renamed = existing && form.name.trim() !== member.name;
  const emailChanged = existing && form.email.trim().toLowerCase() !== member.email.toLowerCase();
  // As in Settings, a new email or password for your own account needs your current one.
  const confirming = ownAccount && (emailChanged || password.next);
  const submit = async (event) => {
    event.preventDefault();
    const payload = { ...form, assignedClients: form.assignedClients.join(', ') };
    if (existing) {
      const changed = Object.fromEntries(Object.entries(details).filter(([key, value]) => value.trim() !== saved[key]));
      if (password.next) changed.newPassword = password.next;
      if (confirming) changed.currentPassword = password.current;
      if (!await updateUser(member.id, { ...payload, ...changed })) return;
      // The old invitation went to the old address and has stopped working, so hand over the new one.
      if (emailChanged && form.status === 'Invited') setInvitation(await renewInvitation(member.id));
      else closeModal();
    } else {
      setInvitation(await inviteUser(payload));
    }
  };

  const detailProps = (name) => ({
    className: inputClass, value: details[name] ?? saved?.[name] ?? '', disabled: !saved || saving,
    onChange: (event) => setDetails({ ...details, [name]: event.target.value }),
  });
  const detailField = ({ name, label, ...attributes }) => (
    <label key={name} className={name === 'streetAddress' ? 'block sm:col-span-2' : 'block'}><span className={labelClass}>{t(label)}</span>
      <input {...detailProps(name)} {...attributes} autoComplete="off" />
    </label>
  );
  // A display name that is just their name follows it, here and on the server.
  const displayName = details.displayName ?? (renamed && saved?.displayName === member.name ? form.name : saved?.displayName) ?? '';

  return (
    <Modal open onClose={closeModal} maxWidth={existing && !link ? 'max-w-2xl' : undefined} subtitle={existing && !link ? member.name : undefined}
      title={link ? t("Invitation ready") : existing ? t("Edit account") : t("Invite workspace member")}>
      {link ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">{t`Share this one-time link with ${form.email}. It expires after seven days.`}</p>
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
          {existing && <>
            <PhotoPicker initials={member.initials} photo={live?.photo} disabled={saving}
              onChange={(file) => updateUserPhoto(member.id, file)} />
            <h3 className="text-sm font-semibold text-ink">{t('Account details')}</h3>
          </>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label><span className={labelClass}>{t("Full name")}</span>
                <input className={inputClass} value={form.name} required maxLength={120} autoComplete="off" aria-describedby="member-name-note" onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </label>
              <p id="member-name-note" role="status" className={hintClass}>
                {renamed && !customer && t('Their clients, tasks, services and notes move to the new name. Past history keeps the old one.')}
              </p>
            </div>
            <div>
              <label><span className={labelClass}>{existing ? t('Sign-in email') : t("Work email")}</span>
                <input className={inputClass} value={form.email} type="email" required maxLength={254} autoComplete="off" aria-describedby="member-email-note" onChange={(event) => setForm({ ...form, email: event.target.value })} />
              </label>
              <p id="member-email-note" role="status" className={hintClass}>
                {emailChanged && !ownAccount && t(form.status === 'Invited' ? 'Their current invitation link stops working. You get a new one after saving.'
                  : 'They sign in with this address from now on. Let them know.')}
              </p>
            </div>
            {existing && <>
              <label className="block"><span className={labelClass}>{t('Display name')}</span>
                <input {...detailProps('displayName')} value={displayName} required maxLength={100} autoComplete="off" />
              </label>
              {[...CONTACT_FIELDS, ...WORK_FIELDS].map(detailField)}
            </>}
          </div>
          {existing && <>
            {account.error && <p role="alert" className="text-sm text-danger">{t('The account details could not be loaded.')}{' '}
              <button type="button" className="font-semibold underline cursor-pointer" onClick={account.reload}>{t('Try again')}</button></p>}
            {customer && <p className="text-xs text-muted">{t('This changes the portal login. The company’s contact persons are edited in Contacts.')}</p>}
            <h3 className={sectionClass}>{t('Mailing address')}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{ADDRESS_FIELDS.map(detailField)}</div>
            <h3 className={sectionClass}>{t('Preferences')}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block"><span className={labelClass}>{t('Language')}</span>
                <select {...detailProps('language')}>
                  <option value="">{t('Same as their browser')}</option>
                  {languages.map(({ code, label }) => <option key={code} value={code} lang={code}>{label}</option>)}
                </select>
              </label>
              <label className="block"><span className={labelClass}>{t('Appearance')}</span>
                <select {...detailProps('theme')}>
                  {[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                </select>
              </label>
            </div>
            <h3 className={sectionClass}>{t('Password')}</h3>
            {member.status === 'Invited' ? <p className="text-xs text-muted">{t('They choose their password when they accept the invitation.')}</p> : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="member-password">{t('New password')}</label>
                  <div className="relative">
                    <input id="member-password" className={`${inputClass} pr-11`} type={password.shown ? 'text' : 'password'} minLength={8} maxLength={256}
                      autoComplete="new-password" aria-describedby="member-password-note" value={password.next} disabled={saving}
                      onChange={(event) => setPassword({ ...password, next: event.target.value })} />
                    <button type="button" className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center text-muted hover:text-ink"
                      aria-label={t(password.shown ? 'Hide password' : 'Show password')} onClick={() => setPassword({ ...password, shown: !password.shown })}>
                      {password.shown ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <p id="member-password-note" className={hintClass}>
                    {t(!password.next ? 'Leave empty to keep the current password.' : ownAccount ? 'Use at least 8 characters.'
                      : 'Use at least 8 characters. They are signed out and need this password to sign in, so pass it on.')}
                  </p>
                </div>
                {confirming && (
                  <label className="block"><span className={labelClass}>{t('Current password')}</span>
                    <input className={inputClass} type="password" required maxLength={256} autoComplete="current-password" value={password.current} disabled={saving}
                      onChange={(event) => setPassword({ ...password, current: event.target.value })} />
                    <span className="mt-1.5 block text-xs text-muted">{t('Confirm it is you to change your own email or password.')}</span>
                  </label>
                )}
              </div>
            )}
            <h3 className={sectionClass}>{t('Two-step sign-in')}</h3>
            <MemberTwoStep member={live || member} own={ownAccount} client={customer} onLeave={closeModal} />
            <h3 className={sectionClass}>{t('Access')}</h3>
          </>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <span className="mt-1.5 block text-xs text-muted">{t('This customer account can access the selected company’s portal.')}</span>
            </label>
          )}
          {['Agent', 'Finance Employee'].includes(form.role) && (
            <fieldset className="max-h-44 overflow-auto rounded-lg border border-line p-3 text-sm">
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
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {existing && member.id !== activeUser?.id && (
              <DeleteAction inline name={member.name} className="mr-auto"
                message={t('The account is signed out, cannot sign in again, and disappears from the workspace. Its email address stays reserved. The data stays in the database.')}
                onDelete={async () => {
                  if (!await deleteRecord('users', member.id, 'User deleted.')) return false;
                  closeModal();
                  return true;
                }} />
            )}
            {member?.status === 'Invited' && (
              <SecondaryButton onClick={async () => setInvitation(await renewInvitation(member.id))}>{t("Generate new link")}</SecondaryButton>
            )}
            <SecondaryButton onClick={closeModal}>{t("Cancel")}</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>{existing ? t("Save changes") : t("Create invitation")}</PrimaryButton>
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
  recordClientPayment: 'billingManage',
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
      return <CreateBillModal key={modalState.payload?.clientId || 'create-bill'} />;
    case 'recordPayment':
      return <RecordPaymentModal key={modalState.payload?.invoiceId || 'record-pay'} />;
    case 'recordClientPayment':
      return <CombinedPaymentModal key={modalState.payload?.clientId || 'record-client-pay'} />;
    case 'inviteUser':
    case 'editMember':
      return <MemberModal key={modalState.payload?.id || modalState.payload?.role || 'invite-user'} />;
    default:
      return null;
  }
}
