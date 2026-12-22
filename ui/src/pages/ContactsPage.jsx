import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowUpRight, ChevronRight, Mail, MessageCircle, MessagesSquare, Phone, Plus, Send } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';
import DeleteAction from '../components/ui/DeleteAction';
import RowMenu from '../components/ui/RowMenu';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { contactChannels } from '../lib/contactChannels';
import ContactMessageComposer from './ContactMessageComposer';
import TransferMenu from '../components/transfer/TransferMenu';
import {
  Card, FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge, Toolbar,
} from '../components/ui/Primitives';

const fieldClass = 'mt-1.5 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-normal text-ink focus:border-brand-border/40 focus:bg-surface';
const linkClass = 'font-semibold text-brand-text underline-offset-4 hover:underline';
const menuItem = 'w-full px-3.5 py-2 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer disabled:cursor-wait disabled:opacity-60';

const channelIcons = {
  email: { icon: Mail, style: 'bg-brand-soft text-brand-text' },
  phone: { icon: Phone, style: 'bg-teal-soft text-teal' },
  sms: { icon: MessageCircle, style: 'bg-warning-soft text-warning' },
  telegram: { icon: Send, style: 'bg-info-soft text-info' },
  'client-messages': { icon: MessagesSquare, style: 'bg-success-soft text-success' },
};

function ContactChannels({ contact, canMessageClients, onClose }) {
  const { t } = useLanguage();
  const [composing, setComposing] = useState(null);
  const channels = contactChannels(contact, canMessageClients);
  const rowClass = 'flex w-full items-center gap-3 rounded-xl border border-line p-3.5 text-left transition-colors hover:border-line-strong hover:bg-inset';
  if (composing) return <ContactMessageComposer contact={contact} channel={composing} onBack={() => setComposing(null)} onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title={t('Contact client')} subtitle={`${contact.name} · ${contact.clientName}`}>
      <p className="mb-4 text-sm text-muted">{t('Choose an available channel for this contact.')}</p>
      {channels.length ? <ul aria-label={t('Available channels')} className="space-y-2">
        {channels.map((channel) => {
          const { icon: Icon, style } = channelIcons[channel.id];
          const content = <>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${style}`}><Icon size={19} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-ink">{t(channel.label)}</span>
              <span className="block break-words text-xs text-body">{channel.detail}</span>
              <span className="mt-1 block text-xs text-muted">{t(channel.description)}</span>
            </span>
            {channel.external ? <ArrowUpRight size={17} className="shrink-0 text-muted" aria-hidden="true" /> : <ChevronRight size={17} className="shrink-0 text-muted" aria-hidden="true" />}
          </>;
          return <li key={channel.id}>{channel.compose
            ? <button type="button" className={rowClass} onClick={() => setComposing(channel.compose)}>{content}</button>
            : channel.to
            ? <Link to={channel.to} className={rowClass} onClick={onClose}>{content}</Link>
            : <a href={channel.href} className={rowClass} target={channel.external ? '_blank' : undefined} rel={channel.external ? 'noopener noreferrer' : undefined}>{content}</a>}
          </li>;
        })}
      </ul> : <p className="rounded-xl bg-canvas p-4 text-sm text-muted">{t('No contact channels are saved for this person.')}</p>}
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
        <label className="block text-xs font-semibold text-body">
          {t('Client')}
          <select required disabled={Boolean(contact)} name="clientId" className={fieldClass} value={form.clientId} onChange={setField}>
            <option value="">{t('Select a client')}</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.companyName}</option>)}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-body">
            {t('Contact name')}
            <input required maxLength={160} name="name" autoComplete="name" className={fieldClass} value={form.name} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-body">
            {t('Job title')}
            <input maxLength={160} name="jobTitle" autoComplete="organization-title" className={fieldClass} value={form.jobTitle} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-body">
            {t('Email')}
            <input maxLength={254} type="email" name="email" autoComplete="email" className={fieldClass} value={form.email} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-body">
            {t('Phone')}
            <input maxLength={80} type="tel" name="phone" autoComplete="tel" className={fieldClass} value={form.phone} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-body">
            {t('Telegram username')}
            <input maxLength={33} name="telegramUsername" placeholder="@username" autoCapitalize="none" spellCheck={false}
              className={fieldClass} value={form.telegramUsername} onChange={setField} />
          </label>
          <label className="block text-xs font-semibold text-body">
            {t('Telegram chat ID')}
            <input maxLength={21} inputMode="numeric" name="telegramChatId" placeholder={t('Optional')} autoCapitalize="none" spellCheck={false}
              className={fieldClass} value={form.telegramChatId} onChange={setField} />
            <span className="mt-1 block font-normal text-muted">{t('Usually not needed: the chat connects automatically when the contact presses Start in your bot. Enter an ID only if you already know it.')}</span>
          </label>
        </div>
        <label className="block text-xs font-semibold text-body">
          {t('Internal notes')}
          <textarea rows={3} maxLength={2000} name="notes" className={fieldClass} value={form.notes} onChange={setField} />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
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
  const [removing, setRemoving] = useState(null);
  const canEdit = activeRole.permissions.contactsManage;
  const canExport = activeRole.permissions.reportsExport;
  const clientId = params.get('client') ?? '';
  const needle = search.trim().toLocaleLowerCase();
  const visibleContacts = (data?.contacts ?? []).filter((contact) =>
    (!clientId || contact.clientId === clientId) &&
    contact.archived === showArchived &&
    [contact.name, contact.clientName, contact.jobTitle, contact.email, contact.phone, contact.telegramUsername ? `@${contact.telegramUsername}` : '']
      .some((field) => field.toLocaleLowerCase().includes(needle)),
  // A company's people together, its primary contact first, then by name.
  ).sort((left, right) => left.clientName.localeCompare(right.clientName) || Number(right.primary) - Number(left.primary)
    || left.name.localeCompare(right.name));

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
    <div className="space-y-6">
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
      <Card className="overflow-hidden">
        <Toolbar summary={data ? t`${visibleContacts.length} contacts` : null}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search contacts" className="sm:w-72" />
          <FilterSelect
            label="Client"
            value={clientId}
            onChange={(value) => setParams(value ? { client: value } : {}, { replace: true })}
            options={[{ value: '', label: 'All clients' }, ...clients.map((client) => ({ value: client.id, label: client.companyName }))]}
            className="sm:w-56"
          />
          <FilterSelect
            label="Contact status"
            value={showArchived ? 'archived' : 'active'}
            onChange={(value) => setShowArchived(value === 'archived')}
            options={[{ value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }]}
            className="sm:w-36"
          />
        </Toolbar>
        {loading && !data && <p role="status" className="px-5 py-12 text-center text-sm text-muted">{t('Loading contacts…')}</p>}
        {error && (
          <div role="alert" className="flex items-center gap-4 px-5 py-4 text-sm text-danger">
            <span>{t(error.message)}</span>
            <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
          </div>
        )}
        {data && (visibleContacts.length ? (
          <SelectableList rows={visibleContacts} kind="contacts" reload={reload} describe={r => r.name + ' · ' + r.clientName}>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="cell-check"><SelectAllCheck /></th>
                    <th scope="col">{t('Contact name')}</th>
                    <th scope="col" className="hidden md:table-cell">{t('Client')}</th>
                    <th scope="col" className="hidden lg:table-cell">{t('Email')}</th>
                    <th scope="col" className="hidden xl:table-cell">{t('Phone')}</th>
                    <th scope="col" className="cell-actions"><span className="sr-only">{t('Actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleContacts.map((contact) => (
                    <tr key={contact.id}>
                      <td className="cell-check"><RowCheck row={contact} /></td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{contact.name}</span>
                          {contact.primary && <StatusBadge label="Primary contact" />}
                        </div>
                        {contact.jobTitle && <p className="mt-0.5 text-xs text-muted">{contact.jobTitle}</p>}
                        {contact.telegramUsername && <p className="mt-0.5 text-xs text-muted">{t('Telegram')} · @{contact.telegramUsername}</p>}
                        {contact.telegramConnected && <p className="mt-1"><StatusBadge label="Started the Telegram bot" variant="Completed" /></p>}
                        {/* Smaller screens fold the client, email, and phone columns into this cell. */}
                        <p className="mt-1 text-xs md:hidden"><Link to={`/clients/${contact.clientId}`} className={linkClass}>{contact.clientName}</Link></p>
                        {contact.email && <p className="mt-0.5 break-words text-xs text-muted lg:hidden">{contact.email}</p>}
                        {contact.phone && <p className="mt-0.5 text-xs text-muted xl:hidden">{contact.phone}</p>}
                      </td>
                      <td className="hidden md:table-cell"><Link to={`/clients/${contact.clientId}`} className={linkClass}>{contact.clientName}</Link></td>
                      <td className="hidden lg:table-cell whitespace-nowrap">{contact.email || '—'}</td>
                      <td className="hidden xl:table-cell whitespace-nowrap tabular-nums">{contact.phone || '—'}</td>
                      <td className="cell-actions">
                        <div className="inline-flex items-center gap-1.5">
                          <SecondaryButton className="whitespace-nowrap px-3! py-1.5! text-xs!" aria-label={t`Contact ${contact.name}`} onClick={() => setContacting(contact)}>
                            <MessagesSquare size={14} aria-hidden="true" />{t('Contact')}
                          </SecondaryButton>
                          {/* The primary contact is edited in the company's details; its empty slot keeps the buttons in line. */}
                          {canEdit && contact.primary && <span className="inline-block w-7" aria-hidden="true" />}
                          {canEdit && !contact.primary && (
                            <RowMenu label={t`Actions for ${contact.name}`}>
                              {!contact.archived && <button type="button" className={menuItem} onClick={() => setEditor(contact)}>{t('Edit')}</button>}
                              <button type="button" className={menuItem} disabled={changing || loading} onClick={() => archive(contact)}>{t(contact.archived ? 'Restore' : 'Archive')}</button>
                              {activeRole.permissions.recordsDelete && <>
                                <div className="my-1 border-t border-line-soft" />
                                <button type="button" className={`${menuItem} text-danger!`} onClick={() => setRemoving(contact)}>{t('Delete')}</button>
                              </>}
                            </RowMenu>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SelectableList>
        ) : <p className="px-5 py-12 text-center text-sm text-muted">{t('No contacts match these filters.')}</p>)}
      </Card>
      {removing && <DeleteAction name={removing.name} open onClose={() => setRemoving(null)} onDelete={() => remove(removing)} />}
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
