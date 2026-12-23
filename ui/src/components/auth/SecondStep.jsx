import { useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { useCodeForm } from '../../lib/twoStep';
import { requestWorkspace } from '../../lib/workspaceApi';
import { PrimaryButton, SecondaryButton } from '../ui/Primitives';
import { AppSetup, CodeField, FormError, StepTitle } from './Authenticator';

// What a sign-in still needs after the password (`step`, from the API): a code from the authenticator app or, for
// staff who have none yet, setting one up. `onSignedIn(user)` follows at once, `onDone(user)` when it is time to
// open the workspace: after a set-up, once the recovery codes are saved. `onRestart(message)` starts over.
export function SecondStep({ step, titleId, passwordSaved, onSignedIn, onDone, onRestart }) {
  const { t } = useLanguage();
  const { finishSignIn } = useCrm();
  const [recovery, setRecovery] = useState(false);
  const signedIn = useRef(null);

  async function send(code) {
    try {
      const { user, recoveryCodes } = await finishSignIn(step.challenge, code);
      signedIn.current = user;
      onSignedIn?.(user);
      return recoveryCodes;
    } catch (error) {
      if (error.status === 401) onRestart(error.message);
      throw error;
    }
  }
  const form = useCodeForm(async ({ code }) => {
    await send(code);
    onDone(signedIn.current);
  });

  if (step.step === 'setup') {
    return (
      <AppSetup app={step} titleId={titleId} confirm={send} submitLabel="Turn on and sign in" title={t('Set up two-step sign-in')}
        lead={`${passwordSaved ? `${t('Your password is saved.')} ` : ''}${t('Besides your password, you sign in with a code from your phone. You set this up once.')}`}
        onDone={() => onDone(signedIn.current)} onCancel={() => onRestart('')} cancelLabel="Back to sign in" />
    );
  }
  return (
    <>
      <h1 id={titleId}>{t(recovery ? 'Enter a recovery code' : 'Enter your code')}</h1>
      <p className="auth-lead">
        {recovery ? t('Use one of the codes you saved when you set up two-step sign-in. Each works once.')
          : t('Open Google Authenticator, or the app you use, and enter the code for Shalom CRM.')}
      </p>
      <form className="mt-7 grid gap-5" onSubmit={form.submit}>
        <CodeField key={recovery} recovery={recovery} autoFocus />
        <FormError>{form.error}</FormError>
        <PrimaryButton type="submit" disabled={form.pending} className="auth-submit w-full">{t(form.pending ? 'Please wait…' : 'Sign in')}</PrimaryButton>
      </form>
      {recovery && <p className="mt-4 text-[13px] text-muted">{t('No phone and no recovery codes? Ask our team to reset your two-step sign-in.')}</p>}
      <div className="auth-switch">
        <button type="button" className="auth-link cursor-pointer" onClick={() => { setRecovery(!recovery); form.clearError(); }}>{t(recovery ? 'Use the app instead' : 'Use a recovery code')}</button>
        <button type="button" className="auth-link cursor-pointer" onClick={() => onRestart('')}>{t('Back to sign in')}</button>
      </div>
    </>
  );
}

// Clients choose. Someone who just accepted an invitation is asked once, with the password they set; later it is
// in Settings (pages/TwoStepSettings.jsx).
export function SetupOffer({ password, titleId, onDone }) {
  const { t } = useLanguage();
  const { refresh } = useCrm();
  const [app, setApp] = useState(null);
  const form = useCodeForm(async () => setApp(await requestWorkspace('/me/two-step/setup', 'POST', { currentPassword: password })));
  if (app) {
    return (
      <AppSetup app={app} titleId={titleId} submitLabel="Turn on" title={t('Set up two-step sign-in')}
        lead={t('Besides your password, you sign in with a code from your phone. You set this up once.')}
        confirm={async (code) => {
          const { recoveryCodes } = await requestWorkspace('/me/two-step/confirm', 'POST', { challenge: app.challenge, code });
          refresh(); // The workspace that opens next knows it is on.
          return recoveryCodes;
        }}
        onDone={onDone} onCancel={onDone} cancelLabel="Not now" />
    );
  }
  return (
    <form onSubmit={form.submit}>
      <span className="auth-done mb-4"><ShieldCheck size={24} aria-hidden="true" /></span>
      <StepTitle id={titleId} title={t('Your account is ready')}
        lead={t('Add two-step sign-in? You then also enter a code from your phone, so a stolen password alone opens nothing.')} />
      <div className="mt-7 grid gap-3">
        <FormError>{form.error}</FormError>
        <PrimaryButton type="submit" disabled={form.pending} className="auth-submit w-full">{t(form.pending ? 'Please wait…' : 'Set up two-step sign-in')}</PrimaryButton>
        <SecondaryButton onClick={onDone} className="auth-submit w-full">{t('Not now')}</SecondaryButton>
      </div>
      <p className="mt-4 text-center text-[13px] text-muted">{t('You can turn it on later in Settings.')}</p>
    </form>
  );
}
