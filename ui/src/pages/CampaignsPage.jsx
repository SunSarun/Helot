import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, Plus } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { dateLabel } from '../lib/dates';
import { requestWorkspace } from '../lib/workspaceApi';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import {
  FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge,
} from '../components/ui/Primitives';

const channels = ['Email', 'Phone', 'SMS'];
const outcomes = ['Pending', 'Sent', 'Skipped'];
const fieldClass = 'mt-1.5 w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3.5 py-2.5 text-sm font-normal text-[#1E1926] focus:border-[#401457]/40 focus:bg-white';
const panelClass = 'rounded-2xl border border-[#ECE9F1] bg-white';
const linkClass = 'font-semibold text-[#401457] underline-offset-4 hover:underline';
const options = (values) => values.map((value) => ({ value, label: value }));

function CampaignEditor({ campaign, contacts, onClose, onSave }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    name: campaign?.name ?? '',
    channel: campaign?.channel ?? 'Email',
    plannedOn: campaign?.plannedOn ?? '',
    message: campaign?.message ?? '',
    contactIds: campaign?.recipients.map((recipient) => recipient.contactId) ?? [],
  });
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const needle = search.trim().toLocaleLowerCase();
  const destination = (contact) => form.channel === 'Email' ? contact.email : contact.phone;
  const eligible = contacts.filter((contact) => !contact.archived && destination(contact));
  const eligibleIds = new Set(eligible.map((contact) => contact.id));
  const filtered = eligible.filter((contact) =>
    [contact.name, contact.clientName, destination(contact)].some((value) => value.toLocaleLowerCase().includes(needle)),
  );
  const unavailable = form.contactIds.filter((id) => !eligibleIds.has(id));
  const setField = (event) => setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }));
  const toggleContact = (id) => setForm((previous) => ({
    ...previous,
    contactIds: previous.contactIds.includes(id)
      ? previous.contactIds.filter((item) => item !== id)
      : [...previous.contactIds, id],
  }));

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      await onSave(form, campaign?.id);
    } catch (error) {
      setError(error.message);
      setSaving(false);
    }
  }

  return (
    <Modal open maxWidth="max-w-2xl" onClose={() => { if (!saving) onClose(); }} title={t(campaign ? 'Edit campaign' : 'New campaign')}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-xs font-semibold text-[#4E465C]">
          {t('Campaign name')}
          <input required maxLength={160} name="name" className={fieldClass} value={form.name} onChange={setField} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Channel')}
            <select name="channel" className={fieldClass} value={form.channel} onChange={setField}>
              {channels.map((channel) => <option key={channel} value={channel}>{t(channel)}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[#4E465C]">
            {t('Planned date')}
            <input type="date" name="plannedOn" className={fieldClass} value={form.plannedOn} onChange={setField} />
          </label>
        </div>
        <label className="block text-xs font-semibold text-[#4E465C]">
          {t('Outreach message')}
          <textarea rows={4} maxLength={6000} name="message" className={fieldClass} value={form.message} onChange={setField} />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-[#4E465C]">{t`Recipients · ${form.contactIds.length} selected`}</legend>
          <SearchInput value={search} onChange={setSearch} placeholder="Find recipients" />
          <div className="max-h-44 divide-y divide-[#F1EFF5] overflow-auto rounded-xl border border-[#ECE9F1]">
            {filtered.map((contact) => (
              <label key={contact.id} className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 text-sm hover:bg-[#FAF9FC]">
                <input type="checkbox" className="mt-1 accent-[#401457]" checked={form.contactIds.includes(contact.id)} onChange={() => toggleContact(contact.id)} />
                <span className="min-w-0">
                  <span className="block font-semibold text-[#1E1926]">{contact.name}</span>
                  <span className="block break-words text-xs text-[#766E84]">{contact.clientName} · {destination(contact)}</span>
                </span>
              </label>
            ))}
            {!filtered.length && <p className="px-3 py-4 text-sm text-[#766E84]">{t('No contacts match this channel and search.')}</p>}
          </div>
          {unavailable.map((id) => (
            <div key={id} className="flex flex-wrap items-center gap-x-2 text-xs text-[#A42843]">
              <span>{campaign?.recipients.find((recipient) => recipient.contactId === id)?.contactName ?? contacts.find((contact) => contact.id === id)?.name ?? id} · {t('Unavailable for this channel')}</span>
              <button type="button" className={linkClass} onClick={() => toggleContact(id)}>{t('Remove')}</button>
            </div>
          ))}
        </fieldset>
        {error && <p role="alert" className="text-sm text-[#A42843]">{t(error)}</p>}
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={() => { if (!saving) onClose(); }}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving || Boolean(unavailable.length)}>{t('Save draft')}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function CampaignDetail({ campaign, busy, onEdit, onChange }) {
  const { t, language, formatDate } = useLanguage();
  const isDraft = campaign.status === 'Draft' && !campaign.archived;
  const isRunning = campaign.status === 'In Progress' && !campaign.archived;
  const hasPending = campaign.recipients.some(({ status }) => status === 'Pending');
  const historyDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' });

  return (
    <div className="space-y-5">
      <Link to="/campaigns" className={`inline-flex items-center gap-2 text-sm ${linkClass}`}><ArrowLeft size={16} aria-hidden="true" />{t('Campaigns')}</Link>
      <PageHeader
        title={campaign.name}
        subtitle={[t(campaign.channel), campaign.plannedOn && formatDate(campaign.plannedOn, true, dateLabel(campaign.plannedOn))].filter(Boolean).join(' · ')}
        actions={(
          <>
            <StatusBadge label={campaign.archived ? 'Archived' : campaign.status} />
            {isDraft && <>
              <SecondaryButton onClick={onEdit}>{t('Edit campaign')}</SecondaryButton>
              <PrimaryButton disabled={busy || !campaign.recipients.length} onClick={() => onChange({ action: 'start' })}>{t('Start tracking')}</PrimaryButton>
            </>}
            {isRunning && <PrimaryButton disabled={busy || hasPending} onClick={() => onChange({ action: 'complete' })}>{t('Complete campaign')}</PrimaryButton>}
            <button type="button" disabled={busy} onClick={() => onChange({ action: campaign.archived ? 'restore' : 'archive' })} className={`px-2 py-2 text-sm disabled:opacity-50 ${linkClass}`}>
              {t(campaign.archived ? 'Restore' : 'Archive')}
            </button>
          </>
        )}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          {campaign.message && <section className={`${panelClass} space-y-2 p-5`}>
            <h2 className="font-bold text-[#1E1926]">{t('Outreach message')}</h2>
            <p className="whitespace-pre-wrap break-words text-sm text-[#4E465C]">{campaign.message}</p>
          </section>}
          <section className={`${panelClass} overflow-hidden`}>
            <div className="border-b border-[#ECE9F1] p-5">
              <h2 className="font-bold text-[#1E1926]">{t('Recipients')}</h2>
              {isDraft && <p className="mt-1 text-xs text-[#766E84]">{t('Start tracking after you finish selecting recipients.')}</p>}
              {isRunning && <p className="mt-1 text-xs text-[#766E84]">{t('Contact each recipient through the selected channel, then record the outcome here.')}</p>}
            </div>
            {campaign.recipients.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#ECE9F1] bg-[#FAF9FC] text-xs text-[#665D74]">
                    <tr>
                      {['Contact name', 'Destination', 'Outcome'].map((label) => <th key={label} scope="col" className="px-5 py-3">{t(label)}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFF5]">
                    {campaign.recipients.map((recipient) => (
                      <tr key={recipient.contactId}>
                        <td className="px-5 py-3">
                          <div className="font-semibold text-[#1E1926]">{recipient.contactName}</div>
                          <div className="text-xs text-[#766E84]">{recipient.clientName}</div>
                        </td>
                        <td className="break-all px-5 py-3 text-[#4E465C]">{recipient.destination}</td>
                        <td className="px-5 py-3">
                          {isRunning ? (
                            <select
                              aria-label={t`Outcome for ${recipient.contactName}`}
                              className="w-full min-w-24 rounded-lg border border-[#E5E1ED] bg-white p-2 text-[#4E465C] disabled:opacity-60"
                              value={recipient.status}
                              disabled={busy}
                              onChange={(event) => onChange({ status: event.target.value }, recipient.contactId)}
                            >
                              {outcomes.map((status) => <option key={status} value={status}>{t(status)}</option>)}
                            </select>
                          ) : <StatusBadge label={recipient.status} variant={recipient.status === 'Sent' ? 'Completed' : undefined} />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="p-5 text-sm text-[#766E84]">{t('No recipients selected.')}</p>}
          </section>
        </div>
        <section className={`${panelClass} p-5`}>
          <h2 className="font-bold text-[#1E1926]">{t('Campaign history')}</h2>
          <ol className="mt-3 divide-y divide-[#F1EFF5]">
            {campaign.history.map((event) => (
              <li key={event.id} className="py-3">
                <p className="text-sm font-semibold text-[#1E1926]">{t(event.action)}{event.detail && ` · ${event.detail}`}</p>
                <p className="mt-0.5 text-xs text-[#766E84]">{event.actor} · {historyDate.format(new Date(event.createdAt))}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

export default function CampaignsPage() {
  const { t, formatDate } = useLanguage();
  const { notify, refresh } = useCrm();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Current');
  const [editor, setEditor] = useState(false);
  const [changing, setChanging] = useState(false);
  const selection = params.get('campaign');
  const path = selection ? `/campaigns/${encodeURIComponent(selection)}` : '/campaigns';
  const { data, error, loading, reload } = useWorkspaceData(path);
  const contactData = useWorkspaceData(editor ? '/contacts' : null);
  const campaign = data?.campaign;
  const needle = search.trim().toLocaleLowerCase();
  const list = (data?.campaigns ?? []).filter((item) =>
    item.name.toLocaleLowerCase().includes(needle) &&
    (filter === 'Archived' ? item.archived : !item.archived && (filter === 'Current' || filter === item.status)),
  );

  async function save(form, id) {
    const result = await requestWorkspace(id ? `/campaigns/${id}` : '/campaigns', id ? 'PATCH' : 'POST', form);
    setEditor(false);
    setParams({ campaign: result.campaign.id });
    if (id) reload();
    notify('Campaign saved.');
  }

  async function change(form, recipientId) {
    setChanging(true);
    try {
      await requestWorkspace(recipientId ? `${path}/recipients/${recipientId}` : path, 'PATCH', form);
      reload();
      notify('Campaign updated.');
    } catch (error) {
      if (error.status === 401) refresh();
      notify(error.message, 'error');
    } finally {
      setChanging(false);
    }
  }

  return (
    <div className="space-y-5">
      {!selection ? (
        <PageHeader
          title={t('Campaigns')}
          subtitle={t('Plan client outreach and track each contact outcome.')}
          actions={<PrimaryButton onClick={() => setEditor(true)}><Plus size={16} aria-hidden="true" />{t('New campaign')}</PrimaryButton>}
        />
      ) : campaign && (
        <CampaignDetail campaign={campaign} busy={changing || loading} onEdit={() => setEditor(true)} onChange={change} />
      )}
      {loading && !data && <p role="status" className="rounded-2xl bg-white p-6 text-sm text-[#766E84]">{t('Loading campaigns…')}</p>}
      {error && (
        <div role="alert" className={`${panelClass} flex flex-wrap items-center gap-4 p-4 text-sm text-[#A42843]`}>
          <span>{t(error.message)}</span>
          {selection && <Link to="/campaigns" className={linkClass}>{t('Campaigns')}</Link>}
          <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
        </div>
      )}
      {!selection && (
        <section className={`${panelClass} overflow-hidden`}>
          <div className="flex flex-wrap gap-3 border-b border-[#ECE9F1] p-4">
            <SearchInput value={search} onChange={setSearch} placeholder="Search campaigns" className="w-full sm:w-64" />
            <FilterSelect label="Campaign status" value={filter} onChange={setFilter} options={options(['Current', 'Draft', 'In Progress', 'Completed', 'Archived'])} />
          </div>
          {data && (list.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#ECE9F1] bg-[#FAF9FC] text-xs text-[#665D74]">
                  <tr>
                    {['Campaign name', 'Channel', 'Planned date', 'Recipients', 'Status'].map((label) => <th key={label} scope="col" className="px-5 py-3">{t(label)}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF5] text-[#4E465C]">
                  {list.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-4"><Link className={linkClass} to={`/campaigns?campaign=${item.id}`}>{item.name}</Link></td>
                      <td className="px-5 py-4">{t(item.channel)}</td>
                      <td className="whitespace-nowrap px-5 py-4">{item.plannedOn ? formatDate(item.plannedOn, true, dateLabel(item.plannedOn)) : '—'}</td>
                      <td className="px-5 py-4">{item.status === 'Draft' ? item.recipientCount : t`${item.sentCount} of ${item.recipientCount} sent`}</td>
                      <td className="px-5 py-4"><StatusBadge label={item.archived ? 'Archived' : item.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="p-8 text-center text-sm text-[#766E84]">{t('No campaigns match these filters.')}</p>)}
        </section>
      )}
      {editor && (contactData.data ? (
        <CampaignEditor campaign={campaign} contacts={contactData.data.contacts} onClose={() => setEditor(false)} onSave={save} />
      ) : (
        <Modal open onClose={() => setEditor(false)} title={t(campaign ? 'Edit campaign' : 'New campaign')}>
          {contactData.error ? (
            <div role="alert" className="flex items-center gap-4 text-sm text-[#A42843]">
              <span>{t(contactData.error.message)}</span>
              <SecondaryButton onClick={contactData.reload}>{t('Retry')}</SecondaryButton>
            </div>
          ) : <p role="status" className="text-sm text-[#766E84]">{t('Loading contacts…')}</p>}
        </Modal>
      ))}
    </div>
  );
}
