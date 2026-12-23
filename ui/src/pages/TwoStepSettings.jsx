import { useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { AppSetup, CodeField, FormError, RecoveryCodes } from '../components/auth/Authenticator';
import { PrimaryButton, SecondaryButton, StatusBadge } from '../components/ui/Primitives';
import { localizedDate, useLanguage } from '../locales/language';
import { useCodeForm } from '../lib/twoStep';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';

const path = '/me/two-step';
const FEW_CODES = 3;

// What can be changed once it is on. Each needs a code first: an open session alone is not enough.
const CHANGES = {
  setup: { label: 'Use another phone', note: 'First, enter a code from the phone you use now.' },
  'recovery-codes': { label: 'New recovery codes', note: 'Enter a code from your app. Your old recovery codes stop working.' },
  off: { label: 'Turn off', note: 'Enter a code from your app. Your password alone will open your account.' },
};

// Two-step sign-in for whoever is signed in: set up their authenticator app, move it to another phone, get new
// recovery codes and, for clients, turn it off.
export default function TwoStepSettings() {
  const { t, language } = useLanguage();
  const { activeUser, refresh } = useCrm();
  const { data, error, reload } = useWorkspaceData(path);
  const [change, setChange] = useState(''); // a key of CHANGES while its code is asked for
  const [recovery, setRecovery] = useState(false);
  const [app, setApp] = useState(null);
  const [codes, setCodes] = useState(null);

  function done() {
    setChange('');
    setApp(null);
    setCodes(null);
    reload();
    refresh(); // Administrators see it in User accounts.
  }
  const form = useCodeForm(async ({ code, currentPassword }) => {
    const answer = await requestWorkspace(`${path}/${change}`, 'POST', { code, currentPassword });
    if (change === 'setup') setApp(answer);
    else if (answer.recoveryCodes) setCodes(answer.recoveryCodes);
    else done();
  });
  function choose(next) {
    setChange(next);
    setRecovery(false);
    form.clearError();
  }

  if (codes) return <RecoveryCodes codes={codes} account={activeUser.email} onDone={done} />;
  if (app) {
    return (
      <AppSetup app={app} submitLabel={data?.enabled ? 'Use this phone' : 'Turn on'} title={t('Set up your authenticator app')}
        lead={t('Your other devices are signed out when you finish.')}
        confirm={async (code) => {
          const { recoveryCodes } = await requestWorkspace(`${path}/confirm`, 'POST', { challenge: app.challenge, code });
          refresh(); // The alert to set it up goes now, also for someone who leaves before saving their codes.
          return recoveryCodes;
        }}
        onDone={done} onCancel={done} />
    );
  }
  if (!data) return error
    ? <div className="flex flex-wrap items-center gap-3" role="alert"><span>{t(error.message)}</span><SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton></div>
    : <p role="status" className="text-sm">{t('Loading…')}</p>;

  const { enabled, required, since, recoveryCodesLeft: left } = data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge label={enabled ? 'On' : required ? 'Not set up' : 'Off'} variant={enabled ? 'Completed' : required ? 'Pending' : 'Inactive'} />
        {enabled && <span className="text-muted">{t`Since ${localizedDate(since, language)}`} · {left ? t`${left} recovery codes left` : t('No recovery codes left')}</span>}
      </div>
      {!enabled && (
        <p className="text-sm text-body">
          {t(required ? 'Your role needs it. Set it up now, or when you next sign in.' : 'Optional, and safer: a stolen password alone then opens nothing.')}
        </p>
      )}
      {enabled && !change && left <= FEW_CODES && (
        <p role="status" className="rounded-lg bg-warning-soft p-3 text-sm text-warning">{t('Make new recovery codes, so you can still sign in if you lose your phone.')}</p>
      )}

      {change ? (
        <form onSubmit={form.submit} className="max-w-md space-y-4 rounded-xl border border-line bg-inset p-4">
          {enabled ? <>
            <p className="text-sm">{t(CHANGES[change].note)}</p>
            <CodeField key={recovery} recovery={recovery} autoFocus />
          </> : (
            <label className="auth-field">{t('Current password')}
              <input name="currentPassword" type="password" autoComplete="current-password" required maxLength={256} autoFocus />
            </label>
          )}
          <FormError>{form.error}</FormError>
          <div className="flex flex-wrap items-center gap-2">
            <PrimaryButton type="submit" disabled={form.pending}>{t(form.pending ? 'Please wait…' : change === 'off' ? 'Turn off' : 'Continue')}</PrimaryButton>
            <SecondaryButton onClick={() => choose('')}>{t('Cancel')}</SecondaryButton>
            {enabled && <button type="button" className="auth-link cursor-pointer px-2 text-[13px]" onClick={() => { setRecovery(!recovery); form.clearError(); }}>{t(recovery ? 'Use the app instead' : 'Use a recovery code')}</button>}
          </div>
        </form>
      ) : enabled ? (
        <div className="flex flex-wrap gap-2">
          {Object.entries(CHANGES).filter(([key]) => key !== 'off' || !required).map(([key, { label }]) => (
            <SecondaryButton key={key} onClick={() => choose(key)}>{t(label)}</SecondaryButton>
          ))}
        </div>
      ) : (
        <PrimaryButton onClick={() => choose('setup')}>{t('Set up two-step sign-in')}</PrimaryButton>
      )}
    </div>
  );
}
