import { useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { dateLabel } from '../lib/dates';
import { requestWorkspace } from '../lib/workspaceApi';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { Modal, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const linkClass = 'font-semibold text-[#401457] underline-offset-4 hover:underline';

export function BotStatus({ status }) {
  const { t } = useLanguage();
  if (!status) return null;
  if (!status.tokenConfigured) return <p className="text-sm text-[#A42843]">{t('Save the Telegram bot token in Settings first.')}</p>;
  const botLink = status.botUsername && `https://t.me/${status.botUsername}`;
  return (
    <div className="space-y-1 text-sm text-[#4E465C]">
      <p className="flex flex-wrap items-center gap-2">
        <span className={`inline-block h-2 w-2 rounded-full ${status.listening ? 'bg-[#2F8F5B]' : 'bg-[#C9A227]'}`} aria-hidden="true" />
        <span>{t(status.listening ? 'Listening for /start messages.' : 'Not listening right now. New /start messages are picked up when you check or send.')}</span>
      </p>
      {botLink && <p>{t('To subscribe, people open this link and press Start:')} <a className={linkClass} href={botLink} target="_blank" rel="noreferrer">t.me/{status.botUsername}</a></p>}
      {status.lastError && <p role="alert" className="text-[#A42843]">{t(status.lastError)}</p>}
    </div>
  );
}

function SubscribersDialog({ onClose }) {
  const { t, formatDate } = useLanguage();
  const { notify, refresh } = useCrm();
  const subscribers = useWorkspaceData('/telegram/subscribers');
  const contacts = useWorkspaceData('/contacts');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');
  const data = result ?? subscribers.data;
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
  const link = (chatId, contactId) => run(chatId, async () => {
    const next = await requestWorkspace(`/telegram/subscribers/${chatId}`, 'PUT', { contactId: contactId || null });
    notify(contactId ? 'Telegram subscriber linked.' : 'Telegram subscriber unlinked.');
    return next;
  });

  return (
    <Modal open onClose={onClose} maxWidth="max-w-3xl" title={t('Telegram subscribers')}
      subtitle={t('People who pressed Start in your Telegram bot. Campaigns send to subscribers linked to a contact.')}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <BotStatus status={data} />
          <SecondaryButton onClick={check} disabled={Boolean(busy)}>
            <RefreshCw size={15} aria-hidden="true" className={busy === 'sync' ? 'animate-spin' : ''} />{t('Check for new /start')}
          </SecondaryButton>
        </div>
        {subscribers.error && !data && (
          <div role="alert" className="flex items-center gap-3 text-sm text-[#A42843]">
            <span>{t(subscribers.error.message)}</span>
            <SecondaryButton onClick={subscribers.reload}>{t('Retry')}</SecondaryButton>
          </div>
        )}
        {!data && !subscribers.error && <p role="status" className="text-sm text-[#766E84]">{t('Loading subscribers…')}</p>}
        {data && (data.subscribers.length ? (
          <div className="overflow-x-auto rounded-xl border border-[#ECE9F1]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#ECE9F1] bg-[#FAF9FC] text-xs text-[#665D74]">
                <tr>
                  {['Telegram user', 'Started', 'Status', 'CRM contact'].map((label) => <th key={label} scope="col" className="px-4 py-3">{t(label)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {data.subscribers.map((subscriber) => {
                  const name = subscriber.displayName || (subscriber.username && `@${subscriber.username}`) || subscriber.chatId;
                  return (
                    <tr key={subscriber.chatId}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1E1926]">{name}</div>
                        <div className="text-xs text-[#766E84]">{[subscriber.username && `@${subscriber.username}`, subscriber.phone].filter(Boolean).join(' · ')}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#4E465C]">{formatDate(subscriber.startedAt.slice(0, 10), true, dateLabel(subscriber.startedAt.slice(0, 10)))}</td>
                      <td className="px-4 py-3"><StatusBadge label={subscriber.status === 'Active' ? 'Subscribed' : 'Unsubscribed'} /></td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={t`CRM contact for ${name}`}
                          className="w-full min-w-48 rounded-lg border border-[#E5E1ED] bg-white p-2 text-[#4E465C] disabled:opacity-60"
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
        ) : <p className="rounded-xl bg-[#FAF9FC] p-5 text-sm text-[#766E84]">{t('Nobody has pressed Start in the bot yet.')}</p>)}
      </div>
    </Modal>
  );
}

export function TelegramSubscribersButton() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SecondaryButton onClick={() => setOpen(true)}><Send size={15} aria-hidden="true" />{t('Telegram subscribers')}</SecondaryButton>
      {open && <SubscribersDialog onClose={() => setOpen(false)} />}
    </>
  );
}
