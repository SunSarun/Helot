import { useState } from 'react';
import { Link2, RefreshCw, Send } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { dateLabel } from '../lib/dates';
import { requestWorkspace } from '../lib/workspaceApi';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import FilterBar from '../components/ui/FilterBar';
import { subscriberFilters, worthFiltering } from '../lib/listFilters';
import { useListFilters } from '../lib/useListFilters';
import { Modal, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const linkClass = 'font-semibold text-brand-text underline-offset-4 hover:underline';

export function BotStatus({ status }) {
  const { t } = useLanguage();
  if (!status) return null;
  if (!status.tokenConfigured) return <p className="text-sm text-danger">{t('Save the Telegram bot token in Settings first.')}</p>;
  const botLink = status.botUsername && `https://t.me/${status.botUsername}`;
  return (
    <div className="space-y-1 text-sm text-body">
      <p className="flex flex-wrap items-center gap-2">
        <span className={`inline-block h-2 w-2 rounded-full ${status.listening ? 'bg-success-solid' : 'bg-gold'}`} aria-hidden="true" />
        <span>{t(status.listening ? 'Listening for /start messages.' : 'Not listening right now. New /start messages are picked up when you check or send.')}</span>
      </p>
      {botLink && <p>{t('To subscribe, people open this link and press Start:')} <a className={linkClass} href={botLink} target="_blank" rel="noreferrer">t.me/{status.botUsername}</a></p>}
      {status.lastError && <p role="alert" className="text-danger">{t(status.lastError)}</p>}
    </div>
  );
}

// With `chatId`, only that person: the Telegram chat links whoever is writing.
function SubscribersDialog({ onClose, chatId = '' }) {
  const { t, formatDate } = useLanguage();
  const { notify, refresh } = useCrm();
  const subscribers = useWorkspaceData('/telegram/subscribers');
  const contacts = useWorkspaceData('/contacts');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');
  const data = result ?? subscribers.data;
  const list = useListFilters(subscriberFilters(), { local: true });
  const shown = (data?.subscribers ?? []).filter((item) => (!chatId || item.chatId === chatId) && list.matches(item, [item.displayName, item.username, item.phone]));
  const choices = (contacts.data?.contacts ?? []).filter((contact) => !contact.archived);

  async function run(key, request) {
    if (busy) return;
    setBusy(key);
    try {
      setResult(await request());
    } catch (error) {
      if (error.status === 401) refresh();
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }

  const check = () => run('sync', () => requestWorkspace('/telegram/sync', 'POST', {}));
  const link = (id, contactId) => run(id, async () => {
    const next = await requestWorkspace(`/telegram/subscribers/${id}`, 'PUT', { contactId: contactId || null });
    notify(contactId ? 'Telegram subscriber linked.' : 'Telegram subscriber unlinked.');
    if (chatId) onClose();
    return next;
  });

  return (
    <Modal open onClose={onClose} maxWidth="max-w-3xl" title={t(chatId ? 'Link to a contact' : 'Telegram subscribers')}
      subtitle={t(chatId ? 'Choose who this is. Their agents then see new messages, and campaigns can reach them.'
        : 'People who pressed Start in your Telegram bot. Campaigns send to subscribers linked to a contact.')}>
      <div className="space-y-4">
        {!chatId && <div className="flex flex-wrap items-start justify-between gap-3">
          <BotStatus status={data} />
          <SecondaryButton onClick={check} disabled={Boolean(busy)}>
            <RefreshCw size={15} aria-hidden="true" className={busy === 'sync' ? 'animate-spin' : ''} />{t('Check for new /start')}
          </SecondaryButton>
        </div>}
        {subscribers.error && !data && (
          <div role="alert" className="flex items-center gap-3 text-sm text-danger">
            <span>{t(subscribers.error.message)}</span>
            <SecondaryButton onClick={subscribers.reload}>{t('Retry')}</SecondaryButton>
          </div>
        )}
        {!data && !subscribers.error && <p role="status" className="text-sm text-muted">{t('Loading subscribers…')}</p>}
        {data && (data.subscribers.length ? (
          <div className="overflow-x-auto rounded-xl border border-line">
            {!chatId && worthFiltering(data.subscribers) && <FilterBar list={list} placeholder="Search by name" searchClassName="sm:w-56" summary={t`${shown.length} results`} />}
            {!shown.length && <p className="px-4 py-6 text-center text-sm text-muted">{t('No matching records.')}</p>}
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-inset text-xs text-muted">
                <tr>
                  {['Telegram user', 'Started', 'Status', 'CRM contact'].map((label) => <th key={label} scope="col" className="px-4 py-3">{t(label)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {shown.map((subscriber) => {
                  const name = subscriber.displayName || (subscriber.username && `@${subscriber.username}`) || subscriber.chatId;
                  return (
                    <tr key={subscriber.chatId}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">{name}</div>
                        <div className="text-xs text-muted">{[subscriber.username && `@${subscriber.username}`, subscriber.phone].filter(Boolean).join(' · ')}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-body">{formatDate(subscriber.startedAt.slice(0, 10), true, dateLabel(subscriber.startedAt.slice(0, 10)))}</td>
                      <td className="px-4 py-3"><StatusBadge label={subscriber.status === 'Active' ? 'Subscribed' : 'Unsubscribed'} /></td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={t`CRM contact for ${name}`}
                          className="w-full min-w-48 rounded-lg border border-line bg-surface p-2 text-body disabled:opacity-60"
                          value={subscriber.contactId}
                          disabled={Boolean(busy) || !contacts.data}
                          onChange={(event) => link(subscriber.chatId, event.target.value)}
                        >
                          <option value="">{t('Not linked')}</option>
                          {choices.map((contact) => (
                            <option key={contact.id} value={contact.id}>{contact.name} · {contact.clientName}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="rounded-xl bg-inset p-5 text-sm text-muted">{t('Nobody has pressed Start in the bot yet.')}</p>)}
      </div>
    </Modal>
  );
}

export function TelegramSubscribersButton({ chatId }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SecondaryButton onClick={() => setOpen(true)}>{chatId ? <Link2 size={15} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}{t(chatId ? 'Link to a contact' : 'Telegram subscribers')}</SecondaryButton>
      {open && <SubscribersDialog chatId={chatId} onClose={() => setOpen(false)} />}
    </>
  );
}
