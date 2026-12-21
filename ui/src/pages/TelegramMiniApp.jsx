import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Send } from 'lucide-react';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';
import { useCrm } from '../context/CrmContext';
import { announceReady, captureLaunch, setBackButton } from '../lib/telegramWebApp';
import { useLanguage } from '../locales/language';

// Entry point of the Telegram Mini App. Telegram opens /tg with signed launch data.
// A linked Telegram account goes straight to the client portal or the staff workspace.
// Otherwise the person signs in once with their CRM account to link it.
export default function TelegramMiniApp() {
  const { t } = useLanguage();
  const { telegramSignIn, telegramLink } = useCrm();
  const navigate = useNavigate();
  const [launch] = useState(() => captureLaunch());
  const [state, setState] = useState(() => (launch ? { status: 'checking' } : { status: 'outside' }));
  const [pending, setPending] = useState(false);
  const started = useRef(false);
  const signInRef = useRef(telegramSignIn);

  useEffect(() => {
    signInRef.current = telegramSignIn;
  });

  const openWorkspace = useCallback((user) => {
    navigate(user?.permissions?.portalAccess ? '/portal' : '/overview', { replace: true });
  }, [navigate]);

  const start = useCallback(async () => {
    setState({ status: 'checking' });
    try {
      const result = await signInRef.current(launch.initData);
      if (result.linked) openWorkspace(result.user);
      else setState({ status: 'link', firstName: result.firstName });
    } catch (error) {
      setState({ status: 'error', message: error instanceof TypeError ? 'The workspace is unavailable. Try again shortly.' : error.message });
    }
  }, [launch, openWorkspace]);

  useEffect(() => {
    announceReady();
    setBackButton(false);
    if (!launch) return undefined;
    // Deferred so the effect itself does not set state. The guard keeps it to one request.
    const timer = setTimeout(() => {
      if (started.current) return;
      started.current = true;
      start();
    }, 0);
    return () => clearTimeout(timer);
  }, [launch, start]);

  async function link(event) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setState((previous) => ({ ...previous, error: '' }));
    try {
      openWorkspace(await telegramLink(launch.initData, String(form.get('email') || ''), String(form.get('password') || '')));
    } catch (error) {
      setState((previous) => ({ ...previous, error: error instanceof TypeError ? 'The workspace is unavailable. Try again shortly.' : error.message }));
    } finally {
      setPending(false);
    }
  }

  const heading = state.status === 'link'
    ? (state.firstName ? t`Hi ${state.firstName}, link your account` : t('Link your account'))
    : state.status === 'outside' ? t('Open this app in Telegram') : t('Shalom CRM');

  return (
    <main className="auth-shell tg-entry">
      <div className="auth-content">
        <section className="auth-form" aria-labelledby="tg-title">
          <div className="auth-wordmark">
            <span className="auth-wordmark-icon"><img src="/logo-white.png" alt="" width="30" height="30" /></span>
            <div>
              <p className="font-bold leading-tight">Shalom Solution</p>
              <p className="mt-0.5 text-xs text-[#665D74]">{t('CRM Workspace')}</p>
            </div>
          </div>
          <h1 id="tg-title">{heading}</h1>

          {state.status === 'checking' && <p className="mt-4 text-sm text-[#665D74]" role="status">{t('Opening your workspace…')}</p>}

          {state.status === 'outside' && (
            <div className="mt-4 grid gap-4 text-sm text-[#51465D]">
              <p>{t('This page is the Shalom CRM Telegram app. Open it from the menu button in our Telegram bot.')}</p>
              <Link to="/login" className="auth-link">{t('Sign in on the web instead')}</Link>
            </div>
          )}

          {state.status === 'error' && (
            <div className="mt-4 grid gap-4">
              <p role="alert" className="text-sm text-[#A42843]">{t(state.message)}</p>
              <div><SecondaryButton onClick={start}>{t('Try again')}</SecondaryButton></div>
            </div>
          )}

          {state.status === 'link' && (
            <form className="mt-4 grid gap-5" onSubmit={link}>
              <p className="text-sm text-[#51465D]">{t('Sign in once with your Shalom CRM account. Next time, the app opens straight away.')}</p>
              <label className="auth-field">
                {t('Email')}
                <input name="email" type="email" autoComplete="username" required maxLength={254} disabled={pending} />
              </label>
              <label className="auth-field">
                {t('Password')}
                <input name="password" type="password" autoComplete="current-password" required maxLength={256} disabled={pending} />
              </label>
              {state.error && <p role="alert" className="text-sm text-[#A42843]">{t(state.error)}</p>}
              <PrimaryButton type="submit" disabled={pending} className="auth-submit w-full">
                <Send size={16} aria-hidden="true" />{t(pending ? 'Linking…' : 'Link and sign in')}
              </PrimaryButton>
              <p className="text-xs text-[#665D74]">{t('Signing out in the app unlinks this Telegram account.')}</p>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
