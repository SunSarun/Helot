import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import {
  FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge,
} from '../components/ui/Primitives';

const fieldClass = 'mt-1.5 w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3.5 py-2.5 text-sm font-normal text-[#1E1926] focus:border-[#401457]/40 focus:bg-white';
const linkClass = 'font-semibold text-[#401457] underline-offset-4 hover:underline';

function ContactForm({ contact, clients, defaultClientId, onClose, onSave }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    clientId: contact?.clientId ?? defaultClientId,
    name: contact?.name ?? '',
    jobTitle: contact?.jobTitle ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    notes: contact?.notes ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const setField = (event) => setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      await onSave(form, contact?.id);
      onClose();
    } catch (error) {
      setError(error.message);
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} title={t(contact ? 'Edit contact' : 'New contact')}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-xs font-semibold text-[#4E465C]">
          {t('Client')}
          <select required disabled={Boolean(contact)} name="clientId" className={fieldClass} value={form.clientId} onChange={setField}>
            <option value="">{t('Select a client')}</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.companyName}</option>)}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Contact name')}
            <input required maxLength={160} name="name" autoComplete="name" className={fieldClass} value={form.name} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Job title')}
            <input maxLength={160} name="jobTitle" autoComplete="organization-title" className={fieldClass} value={form.jobTitle} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Email')}
            <input maxLength={254} type="email" name="email" autoComplete="email" className={fieldClass} value={form.email} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Phone')}
            <input maxLength={80} type="tel" name="phone" autoComplete="tel" className={fieldClass} value={form.phone} onChange={setField} />
          </label>
        </div>
        <label className="block text-xs font-semibold text-[#4E465C]">
          {t('Internal notes')}
          <textarea rows={3} maxLength={2000} name="notes" className={fieldClass} value={form.notes} onChange={setField} />
        </label>
        {error && <p role="alert" className="text-sm text-[#A42843]">{t(error)}</p>}
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={() => { if (!saving) onClose(); }}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{t('Save contact')}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

export default function ContactsPage() {
  const { t } = useLanguage();
  const { clients, activeRole, notify, refresh } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/contacts');
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editor, setEditor] = useState(null);
  const [changing, setChanging] = useState(false);
  const canEdit = activeRole.permissions.contactsManage;
  const clientId = params.get('client') ?? '';
  const needle = search.trim().toLocaleLowerCase();
  const visibleContacts = (data?.contacts ?? []).filter((contact) =>
    (!clientId || contact.clientId === clientId) &&
    contact.archived === showArchived &&
    [contact.name, contact.clientName, contact.jobTitle, contact.email, contact.phone]
      .some((field) => field.toLocaleLowerCase().includes(needle)),
  );

  async function save(form, contactId) {
    await requestWorkspace(contactId ? `/contacts/${contactId}` : '/contacts', contactId ? 'PATCH' : 'POST', form);
    setShowArchived(false);
    reload();
    notify('Contact saved.');
  }

  async function archive(contact) {
    setChanging(true);
    try {
      await requestWorkspace(`/contacts/${contact.id}`, 'PATCH', { archived: !contact.archived });
      reload();
      notify(contact.archived ? 'Contact restored.' : 'Contact archived.');
    } catch (error) {
      if (error.status === 401) refresh();
      notify(error.message, 'error');
    } finally {
      setChanging(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('Contacts')}
        subtitle={t('Find the people you work with across client accounts.')}
        actions={canEdit && <PrimaryButton onClick={() => setEditor({})} disabled={!clients.length}><Plus size={16} aria-hidden="true" />{t('New contact')}</PrimaryButton>}
      />
      <section className="overflow-hidden rounded-2xl border border-[#ECE9F1] bg-white">
        <div className="flex flex-wrap gap-3 border-b border-[#ECE9F1] p-4">
          <SearchInput value={search} onChange={setSearch} placeholder="Search contacts" className="w-full sm:w-64" />
          <FilterSelect
            label="Client"
            value={clientId}
            onChange={(value) => setParams(value ? { client: value } : {})}
            options={[{ value: '', label: 'All clients' }, ...clients.map((client) => ({ value: client.id, label: client.companyName }))]}
            className="min-w-44"
          />
          <FilterSelect
            label="Contact status"
            value={showArchived ? 'archived' : 'active'}
            onChange={(value) => setShowArchived(value === 'archived')}
            options={[{ value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }]}
          />
        </div>
        {loading && !data && <p role="status" className="p-6 text-sm text-[#766E84]">{t('Loading contacts…')}</p>}
        {error && (
          <div role="alert" className="flex items-center gap-4 p-4 text-sm text-[#A42843]">
            <span>{t(error.message)}</span>
            <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
          </div>
        )}
        {data && (visibleContacts.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#ECE9F1] bg-[#FAF9FC] text-xs text-[#665D74]">
                <tr>
                  {['Contact name', 'Client', 'Email', 'Phone', 'Actions'].map((label) => <th key={label} scope="col" className="px-5 py-3">{t(label)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {visibleContacts.map((contact) => (
                  <tr key={contact.id} className="align-top text-[#4E465C]">
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#1E1926]">{contact.name}</span>
                        {contact.primary && <StatusBadge label="Primary contact" />}
                      </div>
                      {contact.jobTitle && <p className="mt-0.5 text-xs">{contact.jobTitle}</p>}
                    </td>
                    <td className="px-5 py-4"><Link to={`/clients/${contact.clientId}`} className={linkClass}>{contact.clientName}</Link></td>
                    <td className="break-all px-5 py-4">{contact.email || '—'}</td>
                    <td className="whitespace-nowrap px-5 py-4">{contact.phone || '—'}</td>
                    <td className="px-5 py-4">
                      {canEdit && !contact.primary ? (
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {!contact.archived && <button type="button" className={linkClass} onClick={() => setEditor(contact)}>{t('Edit')}</button>}
                          <button type="button" className={linkClass} disabled={changing || loading} onClick={() => archive(contact)}>{t(contact.archived ? 'Restore' : 'Archive')}</button>
                        </div>
                      ) : <span aria-hidden="true">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-8 text-center text-sm text-[#766E84]">{t('No contacts match these filters.')}</p>)}
      </section>
      {editor && (
        <ContactForm
          contact={editor.id ? editor : null}
          clients={clients}
          defaultClientId={clients.some((client) => client.id === clientId) ? clientId : ''}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      )}
    </div>
  );
}
