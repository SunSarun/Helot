import { useState } from 'react';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';
import { useLanguage } from '../locales/language';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { BotStatus } from './TelegramSubscribers';

const path = '/admin/telegram';

export default function TelegramSettings() {
  const { t } = useLanguage();
  const { data, error, reload } = useWorkspaceData(path);
  const [settings, setSettings] = useState(null);
  const [token, setToken] = useState('');
  const [pending, setPending] = useState('');
  const [result, setResult] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (pending || !token.trim()) return;
    setPending('save');
    setResult(null);
    try {
      const saved = await requestWorkspace(path, 'PUT', { token: token.trim() });
      setSettings(saved);
      setToken('');
      setResult(saved);
    } catch (error) {
      setResult({ error: error.message });
    } finally {
      setPending('');
    }
  }

  async function run(action) {
    if (pending) return;
    setPending(action);
    setResult(null);
    try {
      const response = await requestWorkspace(`${path}/${action}`, 'POST', {});
      if (action === 'disconnect') {
        setSettings(response);
        setToken('');
        setResult({ cleared: true });
      } else {
        setResult(response);
      }
    } catch (error) {
      setResult({ error: error.message });
    } finally {
      setPending('');
    }
  }

  if (error) return (
    <div className="flex flex-wrap items-center gap-3" role="alert">
      <span>{t(error.message)}</span>
      <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
    </div>
  );
  const current = settings ?? data;
  if (!current) return <p role="status" className="text-sm">{t('Loading…')}</p>;

  return (
    <form className="space-y-3" onSubmit={submit}>
      <label className="auth-field">{t('Telegram bot token')}
        <input type="password" value={token} onChange={(event) => { setToken(event.target.value); setResult(null); }}
          placeholder={t(current.tokenSaved ? 'Paste a replacement token' : 'Paste your token from BotFather')}
          autoComplete="new-password" autoCapitalize="none" spellCheck={false}
          maxLength={256} required disabled={Boolean(pending)} />
      </label>
      {current.tokenConfigured && <p className="text-sm text-[#665D74]">
        {t(current.tokenSaved ? 'Bot token saved.' : 'Bot token configured on the server.')}
      </p>}
      {current.tokenConfigured && data?.bot && !settings && <BotStatus status={data.bot} />}
      {result?.error && <p role="alert" className="text-sm text-[#A42843]">{t(result.error)}</p>}
      {result?.cleared && <p role="status" className="text-sm text-[#665D74]">{t('Saved Telegram token removed.')}</p>}
      {result?.botId && <p role="status" className="text-sm text-[#0F6B66]">
        {t('Telegram bot verified.')}{' '}
        {result.username
          ? <a className="auth-link" href={`https://t.me/${encodeURIComponent(result.username)}`} target="_blank" rel="noreferrer">@{result.username}</a>
          : <span>{t('Bot ID')} {result.botId}</span>}
      </p>}
      <div className="flex flex-wrap items-center gap-2">
        <PrimaryButton type="submit" disabled={Boolean(pending) || !token.trim()}>
          {t(pending === 'save' ? 'Saving…' : 'Save and verify')}
        </PrimaryButton>
        <SecondaryButton disabled={Boolean(pending) || !current.tokenConfigured} onClick={() => run('check')}>
          {t(pending === 'check' ? 'Checking connection…' : 'Check connection')}
        </SecondaryButton>
        {current.tokenSaved && (
          <button type="button" className="auth-link text-sm disabled:opacity-50" disabled={Boolean(pending)}
            onClick={() => run('disconnect')}>
            {t('Remove saved token')}
          </button>
        )}
      </div>
    </form>
  );
}
