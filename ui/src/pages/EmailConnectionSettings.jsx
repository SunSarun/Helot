import { useState } from 'react';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';
import { useLanguage } from '../locales/language';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';

const path = '/admin/email/stalwart';

const config = {
  fields: [
    { name: 'username', label: 'SMTP username' },
    { name: 'senderEmail', label: 'Sender email', type: 'email' },
  ],
  credentialFlag: 'passwordConfigured',
  credentialConfigured: 'SMTP password configured on the server.',
  credentialMissing: 'Add the mailbox password to the server setting below to check the connection.',
  credentialEnv: 'HELOT_STALWART_SMTP_PASSWORD',
  setupLabel: 'Stalwart server setup',
  setupUrl: 'https://stalw.art/docs/install/platform/docker/',
  saved: 'Mailbox server settings saved.',
  cleared: 'Mailbox server settings cleared.',
  checked: 'Stalwart SMTP login verified.',
};

// Email campaigns are sent through the Stalwart mailbox server over SMTP.
export default function EmailConnectionSettings() {
  const { t } = useLanguage();
  const { data, error, reload } = useWorkspaceData(path);
  if (error) return (
    <div className="flex flex-wrap items-center gap-3" role="alert">
      <span>{t(error.message)}</span>
      <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
    </div>
  );
  if (!data) return <p role="status" className="text-sm">{t('Loading…')}</p>;
  return <EmailForm initial={data} />;
}

function EmailForm({ initial }) {
  const { t } = useLanguage();
  const valuesFrom = (settings) => Object.fromEntries(config.fields.map(({ name }) => [name, settings[name]]));
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(() => valuesFrom(initial));
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);
  const dirty = config.fields.some(({ name }) => form[name].trim() !== saved[name]);
  const configured = config.fields.every(({ name }) => Boolean(saved[name]));
  const hasCredential = saved[config.credentialFlag];

  async function update(action, payload) {
    if (pending) return;
    setPending(true);
    setNotice(null);
    try {
      const result = await requestWorkspace(action ? `${path}/${action}` : path, action ? 'POST' : 'PUT', payload ?? {});
      if (action === 'check') {
        setNotice({ text: config.checked });
      } else {
        setSaved(result);
        setForm(valuesFrom(result));
        setNotice({ text: action ? config.cleared : config.saved });
      }
    } catch (error) {
      setNotice({ text: error.message, error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      update('', form);
    }} onChange={() => setNotice(null)}>
      {saved.host && (
        <p className="break-words text-sm text-[#665D74]">
          {t('SMTP server')} · <span dir="ltr">{saved.host}:{saved.port} · {saved.security.toUpperCase()}</span>
        </p>
      )}
      {config.fields.map(({ name, label, type = 'text', maxLength = 254, pattern }) => (
        <label className="auth-field" key={name}>{t(label)}
          <input value={form[name]} onChange={(event) => setForm({ ...form, [name]: event.target.value })}
            type={type} pattern={pattern} maxLength={maxLength} autoComplete="off" spellCheck={false} required disabled={pending} />
        </label>
      ))}
      <div className="space-y-2 text-sm text-[#665D74]">
        {hasCredential ? (
          <p>{t(config.credentialConfigured)}</p>
        ) : (
          <p>{t(config.credentialMissing)} <code className="[overflow-wrap:anywhere]">{config.credentialEnv}</code></p>
        )}
        <a className="auth-link" href={config.setupUrl} target="_blank" rel="noreferrer">{t(config.setupLabel)}</a>
      </div>
      {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'text-sm text-[#A42843]' : 'text-sm text-[#0F6B66]'}>{t(notice.text)}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <PrimaryButton type="submit" disabled={pending || !dirty}>{t('Save settings')}</PrimaryButton>
        <SecondaryButton onClick={() => update('check')} disabled={pending || dirty || !configured || !hasCredential}>{t('Check connection')}</SecondaryButton>
        {configured && (
          <button type="button" className="auth-link text-sm disabled:opacity-50" disabled={pending} onClick={() => update('disconnect')}>
            {t('Clear settings')}
          </button>
        )}
      </div>
    </form>
  );
}
