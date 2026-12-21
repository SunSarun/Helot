import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Link2, Mail, Plus, Send, Settings2 } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { dateKey, dateLabel, todayKey } from '../lib/dates';
import { requestWorkspace } from '../lib/workspaceApi';
import DeleteAction from '../components/ui/DeleteAction';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import {
  FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge, StatusSelect,
} from '../components/ui/Primitives';
import { TelegramSubscribersButton } from './TelegramSubscribers';

const channels = ['Email', 'Phone', 'SMS', 'Telegram'];
const outcomes = ['Pending', 'Sent', 'Skipped'];
const statuses = ['Current', 'Draft', 'In Progress', 'Completed', 'Archived', 'All statuses'];
const plannedDates = ['Upcoming', 'Past dates', 'Unscheduled'];
const fieldClass = 'mt-1.5 w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3.5 py-2.5 text-sm font-normal text-[#1E1926] focus:border-[#401457]/40 focus:bg-white';
const panelClass = 'rounded-2xl border border-[#ECE9F1] bg-white';
const linkClass = 'font-semibold text-[#401457] underline-offset-4 hover:underline';
const options = (values) => values.map((value) => ({ value, label: value }));
const reachFilters = {
  'All channels': () => true,
  'Has email': (contact) => Boolean(contact.email),
  'Has phone': (contact) => Boolean(contact.phone),
  'Has Telegram username': (contact) => Boolean(contact.telegramUsername),
  'Started the Telegram bot': (contact) => Boolean(contact.telegramConnected),
  'Not started the Telegram bot': (contact) => !contact.telegramConnected,
};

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
  const [reach, setReach] = useState('All channels');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const needle = search.trim().toLocaleLowerCase();
  function destination(contact) {
    if (form.channel === 'Telegram') return contact.telegramDestination || t(contact.telegramConnected ? 'Telegram bot' : 'Invite link needed');
    return form.channel === 'Email' ? contact.email : contact.phone;
  }
  const eligible = contacts.filter((contact) => !contact.archived && destination(contact));
  const eligibleIds = new Set(eligible.map((contact) => contact.id));
  const phoneNeedle = /^[+\d\s().-]+$/.test(needle) ? needle.replace(/\D/g, '') : '';
  const filtered = eligible.filter((contact) => reachFilters[reach](contact)).filter((contact) =>
    [contact.name, contact.clientName, destination(contact), contact.phone, contact.telegramUsername]
      .some((value) => value?.toLocaleLowerCase().includes(needle))
    || Boolean(phoneNeedle && contact.phone?.replace(/\D/g, '').includes(phoneNeedle)),
  );
  const unavailable = form.contactIds.filter((id) => !eligibleIds.has(id));
  const setField = (event) => setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }));
  const allShownSelected = filtered.length > 0 && filtered.every((contact) => form.contactIds.includes(contact.id));
  const toggleShown = () => setForm((previous) => {
    const shown = new Set(filtered.map((contact) => contact.id));
    return {
      ...previous,
      contactIds: allShownSelected
        ? previous.contactIds.filter((id) => !shown.has(id))
        : [...previous.contactIds, ...filtered.map((contact) => contact.id).filter((id) => !previous.contactIds.includes(id))],
    };
  });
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
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput value={search} onChange={setSearch} placeholder="Find recipients" className="flex-1" />
            <FilterSelect label="Filter recipients by channel" value={reach} onChange={setReach} options={options(Object.keys(reachFilters))} className="sm:w-64 sm:shrink-0" />
          </div>
          {filtered.length > 0 && (
            <button type="button" className={`text-xs ${linkClass}`} onClick={toggleShown}>
              {allShownSelected ? t`Clear ${filtered.length} shown` : t`Select ${filtered.length} shown`}
            </button>
          )}
          {form.channel === 'Telegram' && (
            <p className="text-xs text-[#766E84]">{t('Messages reach contacts who pressed Start in your bot. After you start tracking, copy an invite link for anyone who has not.')}</p>
          )}
          {form.channel === 'Email' && (
            <p className="text-xs text-[#766E84]">{t('Emails are sent through the Stalwart mailbox server in Settings. The campaign name is the subject.')}</p>
          )}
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

function telegramRecipientLink(destination) {
  if (/^\+[1-9][0-9]{6,14}$/.test(destination)) return `https://t.me/${destination}`;
  if (/^@[a-z0-9][a-z0-9_]{0,31}$/i.test(destination)) return `https://t.me/${destination.slice(1)}`;
  return '';
}

function RecipientDestination({ channel, destination }) {
  const href = channel === 'Telegram' ? telegramRecipientLink(destination) : '';
  return href
    ? <a className={linkClass} href={href} target="_blank" rel="noreferrer">{destination}</a>
    : destination || '—';
}

function CampaignDetail({ campaign, busy, onEdit, onChange, onSend, onInvite, onDelete, backTo, configuration }) {
  const { t, language, formatDate } = useLanguage();
  const isDraft = campaign.status === 'Draft' && !campaign.archived;
  const isRunning = campaign.status === 'In Progress' && !campaign.archived;
  const hasPending = campaign.recipients.some(({ status }) => status === 'Pending');
  const telegram = campaign.channel === 'Telegram';
  const email = campaign.channel === 'Email';
  const readyCount = campaign.recipients.filter(({ status, telegramChatReady }) => status === 'Pending' && (email || telegramChatReady)).length;
  const historyDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' });

  return (
    <div className="space-y-5">
      <Link to={backTo} className={`inline-flex items-center gap-2 text-sm ${linkClass}`}><ArrowLeft size={16} aria-hidden="true" />{t('Campaigns')}</Link>
      <PageHeader
        title={campaign.name}
        subtitle={[t(campaign.channel), campaign.plannedOn && formatDate(campaign.plannedOn, true, dateLabel(campaign.plannedOn))].filter(Boolean).join(' · ')}
        actions={(
          <>
            <StatusBadge label={campaign.archived ? 'Archived' : campaign.status} />
            {configuration}
            {isDraft && <>
              <SecondaryButton onClick={onEdit}>{t('Edit campaign')}</SecondaryButton>
              <PrimaryButton disabled={busy || !campaign.recipients.length} onClick={() => onChange({ action: 'start' })}>{t('Start tracking')}</PrimaryButton>
            </>}
            {telegram && !campaign.archived && <TelegramSubscribersButton />}
            {isRunning && telegram && <PrimaryButton disabled={busy || !readyCount} onClick={onSend}><Send size={15} aria-hidden="true" />{t('Send to Telegram')}</PrimaryButton>}
            {isRunning && email && <PrimaryButton disabled={busy || !readyCount} onClick={onSend}><Mail size={15} aria-hidden="true" />{t('Send email')}</PrimaryButton>}
            {isRunning && <PrimaryButton disabled={busy || hasPending} onClick={() => onChange({ action: 'complete' })}>{t('Complete campaign')}</PrimaryButton>}
            <button type="button" disabled={busy} onClick={() => onChange({ action: campaign.archived ? 'restore' : 'archive' })} className={`px-2 py-2 text-sm disabled:opacity-50 ${linkClass}`}>
              {t(campaign.archived ? 'Restore' : 'Archive')}
            </button>
            {onDelete && <DeleteAction name={campaign.name} onDelete={onDelete} />}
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
              {isDraft && <p className="mt-1 text-xs text-[#766E84]">{t(telegram ? 'Start tracking after you finish selecting recipients. Telegram messages are sent only to recipients who pressed Start in your bot.' : 'Start tracking after you finish selecting recipients.')}</p>}
              {isRunning && (!(telegram || email) || hasPending) && <p className="mt-1 text-xs text-[#766E84]">{telegram
                ? t`${readyCount} pending recipients can receive Telegram messages now. Send the others their invite link so they can press Start in the bot.`
                : email
                  ? t`Send email delivers the message to ${readyCount} pending recipients, with the campaign name as the subject. Failed emails stay Pending so you can send again.`
                  : t('Contact each recipient through the selected channel, then record the outcome here.')}</p>}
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
                        <td className="break-all px-5 py-3 text-[#4E465C]">
                          <RecipientDestination channel={campaign.channel} destination={recipient.destination} />
                          {telegram && recipient.status === 'Pending' && (recipient.telegramChatReady
                            ? <span className="mt-1.5 block"><StatusBadge label="Started the bot" variant="Completed" /></span>
                            : <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                              <StatusBadge label="Has not pressed Start yet" variant="Pending" />
                              {!campaign.archived && <button type="button" disabled={busy} onClick={() => onInvite(recipient.contactId)} className={`inline-flex items-center gap-1 disabled:opacity-50 ${linkClass}`}>
                                <Link2 size={13} aria-hidden="true" />{t('Copy invite link')}
                              </button>}
                            </span>)}
                        </td>
                        <td className="px-5 py-3">
                          {isRunning ? (
                            <StatusSelect
                              aria-label={t`Outcome for ${recipient.contactName}`}
                              className="min-w-28"
                              value={recipient.status}
                              options={outcomes}
                              disabled={busy}
                              onChange={(event) => onChange({ status: event.target.value }, recipient.contactId)}
                            />
                          ) : <StatusBadge label={recipient.status} />}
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
  const { activeUser, notify, refresh } = useCrm();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [editor, setEditor] = useState(false);
  const [changing, setChanging] = useState(false);
  const selection = params.get('campaign');
  const path = selection ? `/campaigns/${encodeURIComponent(selection)}` : '/campaigns';
  const { data, error, loading, reload } = useWorkspaceData(path);
  const contactData = useWorkspaceData(editor ? '/contacts' : null);
  const campaign = data?.campaign;
  const search = params.get('q') ?? '';
  const status = statuses.find((item) => item === params.get('status')) ?? 'Current';
  const channel = channels.find((item) => item === params.get('channel')) ?? '';
  const configuration = activeUser.permissions?.userAdmin && (
    <Link to={(campaign?.channel || channel) === 'Email' ? '/settings#mail' : '/settings#campaign-connections'} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E4E0EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#2D2638] hover:bg-[#F8F7FA]">
      <Settings2 size={16} aria-hidden="true" />{t('Sending settings')}
    </Link>
  );
  const planned = plannedDates.find((item) => item === params.get('planned')) ?? '';
  const hasFilters = Boolean(search || status !== 'Current' || channel || planned);
  const today = todayKey();
  const needle = search.trim().toLocaleLowerCase();
  const campaigns = data?.campaigns ?? [];
  const list = campaigns.filter((item) => {
    if (needle && !item.name.toLocaleLowerCase().includes(needle)) return false;
    if (channel && item.channel !== channel) return false;
    if (status === 'Archived' && !item.archived) return false;
    if (status !== 'Archived' && status !== 'All statuses') {
      if (item.archived || (status !== 'Current' && item.status !== status)) return false;
    }
    const day = dateKey(item.plannedOn);
    if (planned === 'Upcoming') return day >= today;
    if (planned === 'Past dates') return Boolean(day && day < today);
    return planned !== 'Unscheduled' || !day;
  });

  function campaignParams(id) {
    const next = new URLSearchParams(params);
    if (id) next.set('campaign', id);
    else next.delete('campaign');
    return next;
  }

  function campaignLink(id) {
    const query = campaignParams(id).toString();
    return query ? `/campaigns?${query}` : '/campaigns';
  }

  function updateFilter(key, value) {
    // Another filter may have already changed the URL while React is rendering.
    const next = new URLSearchParams(window.location.search);
    if (value && !(key === 'status' && value === 'Current')) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  async function removeCampaign() {
    try {
      await requestWorkspace(`/campaigns/${encodeURIComponent(campaign.id)}/delete`, 'POST');
    } catch (failure) {
      if (failure.status === 401) refresh();
      throw failure;
    }
    notify('Campaign deleted.');
    navigate(campaignLink());
    return true;
  }

  async function save(form, id) {
    const result = await requestWorkspace(id ? `/campaigns/${id}` : '/campaigns', id ? 'PATCH' : 'POST', form);
    setEditor(false);
    setParams(campaignParams(result.campaign.id));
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

  async function copyInvite(contactId) {
    try {
      const { invite } = await requestWorkspace('/telegram/invites', 'POST', { contactId });
      try {
        await navigator.clipboard.writeText(invite.link);
        notify(t`Invite link for ${invite.contactName} copied. Send it to them so they can press Start.`);
      } catch {
        window.prompt(t('Copy this invite link and send it to the contact.'), invite.link);
      }
    } catch (error) {
      if (error.status === 401) refresh();
      notify(error.message, 'error');
    }
  }

  async function sendCampaign() {
    if (!campaign || changing) return;
    const email = campaign.channel === 'Email';
    if (!window.confirm(email
      ? t('Send this campaign now by email to every pending recipient?')
      : t('Send this campaign now on Telegram to every pending recipient who pressed Start in the bot?'))) return;
    setChanging(true);
    try {
      const response = await requestWorkspace(`/campaigns/${campaign.id}/send`, 'POST', {});
      reload();
      const { sent, unavailable, failed } = response.result;
      notify(email
        ? t`Email results: ${sent} sent, ${failed} failed.`
        : t`Telegram results: ${sent} sent, ${unavailable} not connected to the bot, ${failed} failed.`);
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
          subtitle={t('Send updates to groups of clients and track each result.')}
          actions={<>{configuration}<PrimaryButton onClick={() => setEditor(true)}><Plus size={16} aria-hidden="true" />{t('New campaign')}</PrimaryButton></>}
        />
      ) : campaign && (
        <CampaignDetail configuration={configuration} backTo={campaignLink()} campaign={campaign} busy={changing || loading} onEdit={() => setEditor(true)} onChange={change} onSend={sendCampaign} onInvite={copyInvite}
          onDelete={activeUser.permissions?.recordsDelete ? removeCampaign : undefined} />
      )}
      {loading && !data && <p role="status" className="rounded-2xl bg-white p-6 text-sm text-[#766E84]">{t('Loading campaigns…')}</p>}
      {error && (
        <div role="alert" className={`${panelClass} flex flex-wrap items-center gap-4 p-4 text-sm text-[#A42843]`}>
          <span>{t(error.message)}</span>
          {selection && <Link to={campaignLink()} className={linkClass}>{t('Campaigns')}</Link>}
          <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
        </div>
      )}
      {!selection && (
        <section className={`${panelClass} overflow-hidden`}>
          <div className="flex flex-wrap items-center gap-3 border-b border-[#ECE9F1] p-4">
            <SearchInput value={search} onChange={(value) => updateFilter('q', value)} placeholder="Search campaigns" className="w-full sm:w-64" />
            <FilterSelect label="Campaign status" value={status} onChange={(value) => updateFilter('status', value)} options={options(statuses)} />
            <FilterSelect label="Campaign channel" value={channel} onChange={(value) => updateFilter('channel', value)}
              options={[{ value: '', label: 'All channels' }, ...options(channels)]} />
            <FilterSelect label="Planned date" value={planned} onChange={(value) => updateFilter('planned', value)}
              options={[{ value: '', label: 'All dates' }, ...options(plannedDates)]} />
            {hasFilters && <SecondaryButton onClick={() => setParams({}, { replace: true })}>{t('Clear filters')}</SecondaryButton>}
            {data && <p className="ml-auto text-sm text-[#665D74]" role="status">{t`${list.length} of ${campaigns.length} campaigns`}</p>}
          </div>
          {data && (list.length ? (
            <SelectableList rows={list} kind="campaigns" reload={reload} describe={r => r.name + ' · ' + t(r.status)}>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#ECE9F1] bg-[#FAF9FC] text-xs text-[#665D74]">
                    <tr>
                      <th scope="col" className="w-9" aria-label={t('Select')} />
                      <th scope="col" className="py-3 pl-4 pr-3 sm:px-5">{t('Campaign name')}</th>
                      <th scope="col" className="hidden sm:table-cell px-5 py-3">{t('Channel')}</th>
                      <th scope="col" className="hidden md:table-cell px-5 py-3">{t('Planned date')}</th>
                      <th scope="col" className="hidden md:table-cell px-5 py-3">{t('Recipients')}</th>
                      <th scope="col" className="py-3 pl-2 pr-4 sm:px-5">{t('Status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFF5] text-[#4E465C]">
                    {list.map((item) => (
                      <tr key={item.id}>
                        <td className="w-9 pl-4"><RowCheck row={item} /></td>
                        <td className="py-4 pl-4 pr-3 sm:px-5">
                          <Link className={linkClass} to={campaignLink(item.id)}>{item.name}</Link>
                          <p className="mt-0.5 text-xs text-[#766E84] md:hidden">
                            <span className="sm:hidden">{t(item.channel)} · </span>
                            {item.plannedOn && <>{formatDate(item.plannedOn, true, dateLabel(item.plannedOn))} · </>}
                            {item.status === 'Draft' ? t`${item.recipientCount} recipients` : t`${item.sentCount} of ${item.recipientCount} sent`}
                          </p>
                        </td>
                        <td className="hidden sm:table-cell px-5 py-4">{t(item.channel)}</td>
                        <td className="hidden md:table-cell whitespace-nowrap px-5 py-4">{item.plannedOn ? formatDate(item.plannedOn, true, dateLabel(item.plannedOn)) : '—'}</td>
                        <td className="hidden md:table-cell px-5 py-4">{item.status === 'Draft' ? item.recipientCount : t`${item.sentCount} of ${item.recipientCount} sent`}</td>
                        <td className="py-4 pl-2 pr-4 sm:px-5"><StatusBadge label={item.archived ? 'Archived' : item.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SelectableList>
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
