import { useState } from 'react';
import { PrimaryButton, SecondaryButton, StatusBadge } from '../components/ui/Primitives';
import { useLanguage } from '../locales/language';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';

const path = '/admin/telegram/app';

// The Mini App opens from the bot's menu button. Telegram needs the CRM's public HTTPS address for it.
export default function TelegramMiniAppSettings() {
  const { t } = useLanguage();
  const { data, error, reload } = useWorkspaceData(path);
  const [settings, setSettings] = useState(null);
  const [address, setAddress] = useState(null);
  const [pending, setPending] = useState('');
  const [result, setResult] = useState(null);
  const current = settings ?? data;

  async function run(action) {
    if (pending) return;
    setPending(action);
    setResult(null);
    try {
      const saved = action === 'save'
        ? await requestWorkspace(path, 'PUT', { publicUrl: (address ?? current.publicUrl).trim() })
        : await requestWorkspace(`${path}/disconnect`, 'POST', {});
      setSettings(saved);
      setAddress(null);
      setResult({ message: action === 'save' ? 'Mini App saved. The bot’s menu button now opens it.' : 'Mini App removed from the bot’s menu button.' });
    } catch (failure) {
      setResult({ error: failure.message });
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
  if (!current) return <p role="status" className="text-sm">{t('Loading…')}</p>;
  const value = address ?? current.publicUrl;

  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); run('save'); }}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge label={current.appUrl ? 'On the menu button' : 'Not published'} variant={current.appUrl ? 'Completed' : 'Pending'} />
        <span className="text-[#665D74]">{current.linkedAccounts === 1 ? t('1 linked account') : t`${current.linkedAccounts} linked accounts`}</span>
      </div>
      <label className="auth-field">{t('CRM public address')}
        <input type="url" inputMode="url" value={value} placeholder="https://crm.example.com" maxLength={400}
          autoCapitalize="none" spellCheck={false} disabled={Boolean(pending)} required
          onChange={(event) => { setAddress(event.target.value); setResult(null); }} />
      </label>
      <p className="text-sm text-[#665D74]">
        {current.appUrl
          ? <>{t('The menu button opens')} <span className="font-mono text-xs [overflow-wrap:anywhere]">{current.appUrl}</span></>
          : t('Telegram opens Mini Apps only from a public HTTPS address. Leave this empty until the CRM is published, for example through a Cloudflare Tunnel.')}
      </p>
      {result?.error && <p role="alert" className="text-sm text-[#A42843]">{t(result.error)}</p>}
      {result?.message && <p role="status" className="text-sm text-[#0F6B66]">{t(result.message)}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <PrimaryButton type="submit" disabled={Boolean(pending) || !value.trim() || value.trim() === current.publicUrl}>
          {t(pending === 'save' ? 'Saving…' : 'Save and set menu button')}
        </PrimaryButton>
        {current.appUrl && (
          <button type="button" className="auth-link text-sm disabled:opacity-50" disabled={Boolean(pending)} onClick={() => run('disconnect')}>
            {t('Remove from menu button')}
          </button>
        )}
      </div>
    </form>
  );
}
