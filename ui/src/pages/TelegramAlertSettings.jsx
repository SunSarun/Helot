import { useEffect, useState } from 'react';
import { ExternalLink, Send } from 'lucide-react';
import { Link } from 'react-router';
import { useCrm } from '../context/CrmContext';
import { PrimaryButton, SecondaryButton, StatusBadge } from '../components/ui/Primitives';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';

const path = '/me/telegram';
const CHECK_INTERVAL = 3000;

// What each person hears about, by what their role lets them open.
const topics = ({ portalAccess, tasksManage, communicationsManage, reservationsManage, confidentialDocs, billingManage }) => (portalAccess ? [
  'Messages from your team and colleagues',
  'New invoices and payments received',
  'Progress on your services and requests',
  'Reviewed documents, new reports and shared files',
] : [
  tasksManage && 'Tasks assigned to you and task reminders',
  communicationsManage ? 'Messages from clients and colleagues' : 'Messages from colleagues',
  reservationsManage && 'Consultation, service and company detail requests',
  confidentialDocs && 'Documents clients upload',
  billingManage && 'Services ready to bill',
  'Files shared with you',
].filter(Boolean));

function Switch({ label, hint, checked, disabled, onChange }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line p-4">
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs text-muted">{hint}</span>
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

// What this account is told about: new messages on or off, and the Telegram bot, connected once and then on or off.
export default function TelegramAlertSettings() {
  const { t } = useLanguage();
  const { activeUser, refresh: refreshWorkspace } = useCrm();
  const inBell = Boolean(activeUser.permissions.communicationsManage);
  const [settings, setSettings] = useState(null);
  const [invite, setInvite] = useState(null);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const connected = Boolean(settings?.connected);
  const waiting = Boolean(invite) && !connected;
  const minutes = invite?.minutes;

  async function run(action, request) {
    if (pending) return;
    setPending(action);
    setError('');
    try {
      await request();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending('');
    }
  }
  const load = () => run('load', async () => setSettings(await requestWorkspace(path)));

  // Now, and again on returning to the page: the bot's /start and /stop change the same switch.
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.hidden) return;
      requestWorkspace(path, 'GET', undefined, { signal: controller.signal })
        .then((saved) => { setSettings(saved); setError(''); })
        .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    // Someone who just opened the link in Telegram sees the page follow without reloading it.
    const timer = waiting ? setInterval(refresh, CHECK_INTERVAL) : 0;
    const expiry = waiting ? setTimeout(() => setInvite(null), minutes * 60000) : 0;
    return () => {
      controller.abort();
      clearInterval(timer);
      clearTimeout(expiry);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [waiting, minutes]);

  if (!settings) return error
    ? <div className="flex flex-wrap items-center gap-3" role="alert"><span>{t(error)}</span><SecondaryButton onClick={load}>{t('Retry')}</SecondaryButton></div>
    : <p role="status" className="text-sm">{t('Loading…')}</p>;

  // Staff who answer the Telegram bot also see new messages in the CRM. For everyone else it matters once Telegram is connected.
  const messages = (inBell || connected) && (
    <Switch label={t('New messages')} checked={settings.messages} disabled={Boolean(pending)}
      hint={t(inBell ? 'The bell and a pop-up for messages to the Telegram bot, and every new message on your own Telegram if it is connected.' : 'Turn off to hear only about everything else.')}
      onChange={(wanted) => run('messages', async () => { setSettings(await requestWorkspace(path, 'PUT', { messages: wanted })); refreshWorkspace(); })} />
  );

  if (!settings.available) return <div className="space-y-4">
    {messages}
    <p className="text-sm text-muted">
      {activeUser.permissions.userAdmin
        ? <>{t('The Telegram bot is not set up yet.')} <Link className="auth-link" to="#campaign-connections">{t('Set up the bot')}</Link></>
        : t('The Telegram bot is not set up yet. Ask your administrator to connect it in Settings.')}
    </p>
  </div>;

  return (
    <div className="space-y-4">
      {messages}
      <h3 className={`text-sm font-semibold ${messages ? 'border-t border-line pt-4' : ''}`}>{t('Telegram')}</h3>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge label={!connected ? 'Not connected' : settings.enabled ? 'On' : 'Off'} variant={connected && settings.enabled ? 'Completed' : 'Pending'} />
        {connected && <span className="text-muted">{settings.telegramName ? t`Connected to ${settings.telegramName} on Telegram` : t('Connected to your Telegram')}</span>}
      </div>

      {connected && (
        <Switch label={t('Send me Telegram notifications')} hint={t('You can also send /stop or /start to the bot.')} checked={settings.enabled} disabled={Boolean(pending)}
          onChange={(enabled) => run('switch', async () => setSettings(await requestWorkspace(path, 'PUT', { enabled })))} />
      )}

      <div className="text-sm">
        <p className="font-semibold">{t('What you’ll hear about')}</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-body">
          {topics(activeUser.permissions).filter((topic) => settings.messages || !topic.startsWith('Messages')).map((topic) => <li key={topic}>{t(topic)}</li>)}
        </ul>
        <p className="mt-2 text-xs text-muted">{t('Notifications name the record, never the text of a message.')}</p>
      </div>

      {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}

      {connected ? (
        <button type="button" className="auth-link text-sm disabled:opacity-50" disabled={Boolean(pending)}
          onClick={() => run('disconnect', async () => { setSettings(await requestWorkspace(`${path}/disconnect`, 'POST', {})); setInvite(null); })}>
          {t('Disconnect Telegram')}
        </button>
      ) : invite ? (
        <div className="space-y-3 rounded-xl border border-line bg-inset p-4 text-sm">
          <p>{t`Open the bot and press Start. The link works once, for ${invite.minutes} minutes, and only for you: don’t share it.`}</p>
          <div className="flex flex-wrap items-center gap-3">
            <a className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-brand-hover" href={invite.link} target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden="true" />{t('Open Telegram')}</a>
            <span role="status" className="text-xs text-muted">{t('Waiting for Telegram…')}</span>
          </div>
        </div>
      ) : (
        <PrimaryButton disabled={Boolean(pending)} onClick={() => run('connect', async () => setInvite(await requestWorkspace(`${path}/connect`, 'POST', {})))}>
          <Send size={15} aria-hidden="true" />{t('Connect Telegram')}
        </PrimaryButton>
      )}
    </div>
  );
}
