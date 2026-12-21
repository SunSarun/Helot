import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowUpRight, ChevronRight, Mail, MessageCircle, MessagesSquare, Phone, Plus, Send } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';
import DeleteAction from '../components/ui/DeleteAction';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { contactChannels } from '../lib/contactChannels';
import ContactMessageComposer from './ContactMessageComposer';
import TransferMenu from '../components/transfer/TransferMenu';
import {
  FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge,
} from '../components/ui/Primitives';

const fieldClass = 'mt-1.5 w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3.5 py-2.5 text-sm font-normal text-[#1E1926] focus:border-[#401457]/40 focus:bg-white';
const linkClass = 'font-semibold text-[#401457] underline-offset-4 hover:underline';

const channelIcons = {
  email: { icon: Mail, style: 'bg-[#F3ECF8] text-[#5B2B79]' },
  phone: { icon: Phone, style: 'bg-[#E6F3F2] text-[#146C66]' },
  sms: { icon: MessageCircle, style: 'bg-[#FDF2DC] text-[#9A6314]' },
  telegram: { icon: Send, style: 'bg-[#E4EFFB] text-[#245888]' },
  'client-messages': { icon: MessagesSquare, style: 'bg-[#E6F4EC] text-[#1E6F43]' },
};

function ContactChannels({ contact, canMessageClients, onClose }) {
  const { t } = useLanguage();
  const [composing, setComposing] = useState(null);
  const channels = contactChannels(contact, canMessageClients);
  const rowClass = 'flex w-full items-center gap-3 rounded-xl border border-[#ECE9F1] p-3.5 text-left transition-colors hover:border-[#CFC7DC] hover:bg-[#FAF9FC]';
  if (composing) return <ContactMessageComposer contact={contact} channel={composing} onBack={() => setComposing(null)} onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title={t('Contact client')} subtitle={`${contact.name} · ${contact.clientName}`}>
      <p className="mb-4 text-sm text-[#766E84]">{t('Choose an available channel for this contact.')}</p>
      {channels.length ? <ul aria-label={t('Available channels')} className="space-y-2">
        {channels.map((channel) => {
          const { icon: Icon, style } = channelIcons[channel.id];
          const content = <>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${style}`}><Icon size={19} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[#1E1926]">{t(channel.label)}</span>
              <span className="block break-words text-xs text-[#4E465C]">{channel.detail}</span>
              <span className="mt-1 block text-xs text-[#766E84]">{t(channel.description)}</span>
            </span>
            {channel.external ? <ArrowUpRight size={17} className="shrink-0 text-[#766E84]" aria-hidden="true" /> : <ChevronRight size={17} className="shrink-0 text-[#766E84]" aria-hidden="true" />}
          </>;
          return <li key={channel.id}>{channel.compose
            ? <button type="button" className={rowClass} onClick={() => setComposing(channel.compose)}>{content}</button>
            : channel.to
            ? <Link to={channel.to} className={rowClass} onClick={onClose}>{content}</Link>
            : <a href={channel.href} className={rowClass} target={channel.external ? '_blank' : undefined} rel={channel.external ? 'noopener noreferrer' : undefined}>{content}</a>}
          </li>;
        })}
      </ul> : <p className="rounded-xl bg-[#F8F7FA] p-4 text-sm text-[#766E84]">{t('No contact channels are saved for this person.')}</p>}
      <div className="mt-5 flex justify-end"><SecondaryButton onClick={onClose}>{t('Close')}</SecondaryButton></div>
    </Modal>
  );
}

function ContactForm({ contact, clients, defaultClientId, onClose, onSave }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    clientId: contact?.clientId ?? defaultClientId,
    name: contact?.name ?? '',
    jobTitle: contact?.jobTitle ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    telegramUsername: contact?.telegramUsername ?? '',
    telegramChatId: contact?.telegramChatId ?? '',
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
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Telegram username')}
            <input maxLength={33} name="telegramUsername" placeholder="@username" autoCapitalize="none" spellCheck={false}
              className={fieldClass} value={form.telegramUsername} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Telegram chat ID')}
            <input maxLength={21} inputMode="numeric" name="telegramChatId" placeholder={t('Optional')} autoCapitalize="none" spellCheck={false}
              className={fieldClass} value={form.telegramChatId} onChange={setField} />
            <span className="mt-1 block font-normal text-[#766E84]">{t('Usually not needed: the chat connects automatically when the contact presses Start in your bot. Enter an ID only if you already know it.')}</span>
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
  const [contacting, setContacting] = useState(null);
  const [changing, setChanging] = useState(false);
  const canEdit = activeRole.permissions.contactsManage;
  const canExport = activeRole.permissions.reportsExport;
  const clientId = params.get('client') ?? '';
  const needle = search.trim().toLocaleLowerCase();
  const visibleContacts = (data?.contacts ?? []).filter((contact) =>
    (!clientId || contact.clientId === clientId) &&
    contact.archived === showArchived &&
    [contact.name, contact.clientName, contact.jobTitle, contact.email, contact.phone, contact.telegramUsername ? `@${contact.telegramUsername}` : '']
      .some((field) => field.toLocaleLowerCase().includes(needle)),
  );

  async function save(form, contactId) {
    await requestWorkspace(contactId ? `/contacts/${contactId}` : '/contacts', contactId ? 'PATCH' : 'POST', form);
    setShowArchived(false);
    reload();
    notify('Contact saved.');
  }

  async function remove(contact) {
    try {
      await requestWorkspace(`/contacts/${encodeURIComponent(contact.id)}/delete`, 'POST');
    } catch (failure) {
      if (failure.status === 401) refresh();
      throw failure;
    }
    reload();
    notify('Contact deleted.');
    return true;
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
        subtitle={t('People at your client companies.')}
        actions={(canExport || canEdit) && (
          <>
            <TransferMenu kind="contacts" data={visibleContacts} note={t('Exports the rows that match the current search and filters.')}
              canExport={canExport} canImport={canEdit} onImported={reload} />
            {canEdit && <PrimaryButton onClick={() => setEditor({})} disabled={!clients.length}><Plus size={16} aria-hidden="true" />{t('New contact')}</PrimaryButton>}
          </>
        )}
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
          <SelectableList rows={visibleContacts} kind="contacts" reload={reload} describe={r => r.name + ' · ' + r.clientName}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#ECE9F1] bg-[#FAF9FC] text-xs text-[#665D74]">
                  <tr>
                    <th scope="col" className="w-9" aria-label={t('Select')} />
                    <th scope="col" className="py-3 pl-4 pr-3 sm:px-5">{t('Contact name')}</th>
                    <th scope="col" className="hidden md:table-cell px-5 py-3">{t('Client')}</th>
                    <th scope="col" className="hidden lg:table-cell px-5 py-3">{t('Email')}</th>
                    <th scope="col" className="hidden xl:table-cell px-5 py-3">{t('Phone')}</th>
                    <th scope="col" className="py-3 pl-2 pr-4 sm:px-5"><span className="sr-only md:not-sr-only">{t('Actions')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF5]">
                  {visibleContacts.map((contact) => (
                    <tr key={contact.id} className="align-top text-[#4E465C]">
                      <td className="w-9 pl-4"><RowCheck row={contact} /></td>
                      <td className="py-4 pl-4 pr-3 sm:px-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#1E1926]">{contact.name}</span>
                          {contact.primary && <StatusBadge label="Primary contact" />}
                        </div>
                        {contact.jobTitle && <p className="mt-0.5 text-xs">{contact.jobTitle}</p>}
                          {contact.telegramUsername && <p className="mt-0.5 text-xs">{t('Telegram')} · @{contact.telegramUsername}</p>}
                          {contact.telegramConnected && <p className="mt-1"><StatusBadge label="Started the Telegram bot" variant="Completed" /></p>}
                        {/* Smaller screens fold the client, email, and phone columns into this cell. */}
                        <p className="mt-1 text-xs md:hidden"><Link to={`/clients/${contact.clientId}`} className={linkClass}>{contact.clientName}</Link></p>
                        {contact.email && <p className="mt-0.5 break-words text-xs lg:hidden">{contact.email}</p>}
                        {contact.phone && <p className="mt-0.5 text-xs xl:hidden">{contact.phone}</p>}
                      </td>
                      <td className="hidden md:table-cell px-5 py-4"><Link to={`/clients/${contact.clientId}`} className={linkClass}>{contact.clientName}</Link></td>
                      <td className="hidden lg:table-cell whitespace-nowrap px-5 py-4">{contact.email || '—'}</td>
                      <td className="hidden xl:table-cell whitespace-nowrap px-5 py-4">{contact.phone || '—'}</td>
                      <td className="py-4 pl-2 pr-4 sm:px-5">
                        <div className="flex flex-col items-end gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-start sm:gap-x-3 xl:flex-nowrap">
                          <SecondaryButton className="whitespace-nowrap px-3! py-1.5! text-xs!" aria-label={t`Contact ${contact.name}`} onClick={() => setContacting(contact)}>
                            <MessagesSquare size={14} aria-hidden="true" />{t('Contact client')}
                          </SecondaryButton>
                          {canEdit && !contact.primary && <div className="flex items-center gap-3">
                            {!contact.archived && <button type="button" className={linkClass} onClick={() => setEditor(contact)}>{t('Edit')}</button>}
                            <button type="button" className={linkClass} disabled={changing || loading} onClick={() => archive(contact)}>{t(contact.archived ? 'Restore' : 'Archive')}</button>
                            {activeRole.permissions.recordsDelete && <DeleteAction compact name={contact.name} onDelete={() => remove(contact)} />}
                          </div>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SelectableList>
        ) : <p className="p-8 text-center text-sm text-[#766E84]">{t('No contacts match these filters.')}</p>)}
      </section>
      {contacting && <ContactChannels contact={contacting} canMessageClients={activeRole.permissions.communicationsManage} onClose={() => setContacting(null)} />}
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
