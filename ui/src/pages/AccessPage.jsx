import { chooseLanguage, useLanguage } from '../locales/language';
import { useState } from 'react';
import {
  ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, FileCheck2, Languages, LockKeyhole, Mail, ReceiptText, Send,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useCrm } from '../context/CrmContext';
import { COMPANY_TYPES } from '../data/companyTypes';
import { SERVICE_CATALOG } from '../data/serviceCatalog';
import { PrimaryButton } from '../components/ui/Primitives';
import { FormError } from '../components/auth/Authenticator';
import { SecondStep, SetupOffer } from '../components/auth/SecondStep';
import AuthPreferences from '../components/layout/AuthPreferences';
import { chooseTheme } from '../lib/theme';
import { takeSigninPicks } from '../lib/signinPicks';
import consultationPhoto from '../assets/signin-consultation.webp';

// The consultation form's text fields. `hint` shows in the empty field; `optional` ones may stay empty.
const FIELDS = [
  { name: 'firstName', label: 'First name', hint: 'e.g. Dara', autoComplete: 'given-name' },
  { name: 'lastName', label: 'Last name', hint: 'e.g. Sok', autoComplete: 'family-name' },
  { name: 'resEmail', label: 'Email address', hint: 'name@example.com', type: 'email', autoComplete: 'email', wide: true },
  { name: 'phoneNumber', label: 'Phone number', hint: 'e.g. 012 345 678', type: 'tel', autoComplete: 'tel' },
  { name: 'telegramUsername', label: 'Telegram username', hint: '@username', optional: true, autoComplete: 'off', autoCapitalize: 'none', spellCheck: false },
  { name: 'companyName', label: 'Company name', hint: 'e.g. Khmer Sunrise Co., Ltd.', autoComplete: 'organization' },
];

// What the brand panel says the workspace is for.
const POINTS = [
  [FileCheck2, 'Send documents and follow every service'],
  [ReceiptText, 'See invoices, payments and receipts'],
  [Languages, 'Work in English, Khmer or Chinese'],
];

function Wordmark({ caption, className = '' }) {
  return (
    <div className={`auth-wordmark ${className}`}>
      <span className="auth-wordmark-icon"><img src="/logo-white.png" alt="" width="26" height="26" /></span>
      <div>
        <p className="auth-wordmark-name">Shalom Solution</p>
        <p className="auth-wordmark-caption">{caption}</p>
      </div>
    </div>
  );
}

function FieldLabel({ text, optional }) {
  const { t } = useLanguage();
  return <span>{t(text)}{optional && <span className="font-normal text-muted"> ({t('optional')})</span>}</span>;
}

// A ready-made list of company types; "Other" opens a field to type one. Either way it is sent as `profession`.
function CompanyTypeField() {
  const { t } = useLanguage();
  const [type, setType] = useState('');
  const other = type === 'Other';
  return (
    <>
      <label className="auth-field">
        <FieldLabel text="Company type" optional />
        <select name={other ? undefined : 'profession'} value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">{t('Select a company type')}</option>
          {COMPANY_TYPES.map((name) => <option key={name} value={name}>{t(name)}</option>)}
          <option value="Other">{t('Other')}</option>
        </select>
      </label>
      {other && (
        <label className="auth-field sm:col-span-2">
          <FieldLabel text="Your company type" />
          <input name="profession" type="text" autoComplete="off" autoFocus required maxLength={120} placeholder={t('e.g. Cooperative')} />
        </label>
      )}
    </>
  );
}

// Sign in (/login), accept an invitation (/login?invite=…) and request a consultation (/registration).
export default function AccessPage() {
  const { t, language } = useLanguage();
  const { loginWithCredentials, acceptInvitation, submitReservation, updateOwnSettings, activeUser } = useCrm();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const token = params.get('invite');
  const reservation = location.pathname === '/registration' && !token;
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [step, setStep] = useState(null); // the code this sign-in still needs
  const [offer, setOffer] = useState(null); // a client who just joined: { user, password }
  const enter = (user) => {
    const target = location.state?.from;
    const home = user.permissions?.portalAccess ? '/portal' : '/overview';
    navigate(target?.startsWith('/') && !target.startsWith('//') ? target : home, { replace: true });
  };
  // What was picked on the sign-in page becomes the account's, so the workspace opens the way the page looked.
  // It stays on screen while it saves (chooseLanguage, chooseTheme), so nothing flips back in between.
  const keepPicks = (user) => {
    const changes = Object.fromEntries(Object.entries(takeSigninPicks()).filter(([key, value]) => value !== user.settings?.[key]));
    if (!Object.keys(changes).length) return;
    const saved = updateOwnSettings(changes);
    if (changes.language) chooseLanguage(changes.language, () => saved);
    if (changes.theme) chooseTheme(changes.theme, () => saved);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (pending) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setPending(true);
    try {
      if (reservation) {
        // The form's language lets staff answer in it.
        setConfirmation(await submitReservation({ ...form, language }));
      } else {
        const { user, twoStep } = token
          ? await acceptInvitation(token, form.password)
          : await loginWithCredentials(form.email, form.password);
        if (twoStep) {
          setStep(twoStep);
          return;
        }
        keepPicks(user);
        if (token) setOffer({ user, password: form.password });
        else enter(user);
      }
    } catch (err) {
      setError(err instanceof TypeError ? 'Could not connect to the workspace. Try again shortly.' : err.message);
    } finally {
      setPending(false);
    }
  };

  const title = token ? 'Accept your invitation' : reservation ? 'Request a consultation' : 'Sign in';
  return (
    <main className="auth-shell">
      <div className="auth-brand" style={{ '--signin-photo': `url("${consultationPhoto}")` }}>
        <Wordmark caption={t('Tax and client services')} />
        <div className="auth-brand-copy">
          <p className="auth-brand-headline">{t('Everything for your tax and business services, in one place.')}</p>
          <ul className="auth-brand-points">
            {POINTS.map(([Icon, text]) => (
              <li key={text}>
                <span className="auth-brand-point-icon"><Icon size={16} aria-hidden="true" /></span>
                {t(text)}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="auth-main">
        <header className="auth-top">
          {/* Phones have no brand panel, so the name goes here. */}
          <Wordmark caption={t('CRM Workspace')} className="auth-top-mark" />
          <AuthPreferences />
        </header>

        <section className={`auth-form ${reservation ? 'auth-form-wide' : ''}`} aria-labelledby="auth-title">
          {step ? (
            <SecondStep step={step} titleId="auth-title" passwordSaved={Boolean(token)} onSignedIn={keepPicks} onDone={enter}
              onRestart={(message) => {
                setStep(null);
                setError(message);
                if (token) navigate('/login', { replace: true }); // The invitation is used up: their password works now.
              }} />
          ) : offer ? (
            <SetupOffer password={offer.password} titleId="auth-title" onDone={() => enter(offer.user)} />
          ) : reservation && confirmation ? (
            <div className="grid gap-4">
              <span className="auth-done"><CheckCircle2 size={24} aria-hidden="true" /></span>
              <h1 id="auth-title">{t("Consultation requested")}</h1>
              <p className="text-sm leading-relaxed text-body">
                {t`We received your request for ${t(confirmation.serviceInterest)}. Your reference is ${confirmation.referenceId}.`}
              </p>
              {confirmation.telegramLink && (
                <div className="grid gap-2 rounded-xl bg-info-soft p-4 text-sm text-info">
                  <p className="font-semibold">{t("Get updates on Telegram")}</p>
                  <p>{t("Open our Telegram bot and press Start. We will send news about your consultation there.")}</p>
                  <a className="inline-flex items-center gap-1.5 font-semibold underline" href={confirmation.telegramLink} target="_blank" rel="noopener noreferrer">
                    <Send size={15} aria-hidden="true" />{t("Open Telegram")}
                  </a>
                </div>
              )}
              <p className="auth-switch"><Link className="auth-link" to="/login">{t("Go to sign in")} <ArrowRight size={14} aria-hidden="true" /></Link></p>
            </div>
          ) : (
            <>
              <h1 id="auth-title">{t(title)}</h1>
              <p className="auth-lead">
                {token ? t("Set a password to activate your workspace account.") :
                  reservation ? t("Tell us how we can help your business.") : t("Use your staff or client account to sign in.")}
              </p>
              <form className="mt-7 grid gap-5" onSubmit={submit} key={location.pathname + Boolean(token)}>
                {reservation ? (
                  <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {FIELDS.map(({ name, label, hint, optional, wide, type = 'text', ...input }) => (
                        <label className={`auth-field ${wide ? 'sm:col-span-2' : ''}`} key={name}>
                          <FieldLabel text={label} optional={optional} />
                          <input name={name} type={type} placeholder={t(hint)} required={!optional} maxLength={200} {...input} />
                        </label>
                      ))}
                      <CompanyTypeField />
                    </div>
                    <label className="auth-field">
                      {t("Service")}
                      <select name="serviceInterest" required defaultValue="">
                        <option value="" disabled>{t("Select a service")}</option>
                        {SERVICE_CATALOG.map((service) => <option key={service.id} value={service.name}>{t(service.name)}</option>)}
                      </select>
                    </label>
                    <label className="auth-field">
                      <FieldLabel text="How can we help?" optional />
                      <textarea name="message" rows={4} maxLength={2000} placeholder={t('For example, what you need help with and any deadline.')} />
                    </label>
                  </>
                ) : (
                  <>
                    {!token && (
                      <label className="auth-field">
                        {t("Email address")}
                        <span className="relative">
                          <Mail size={17} className="auth-input-icon" aria-hidden="true" />
                          <input name="email" type="email" autoComplete="username" className="pl-10!" required maxLength={254} />
                        </span>
                      </label>
                    )}
                    <div className="auth-field">
                      <label htmlFor="password">{token ? t("New password") : t("Password")}</label>
                      <div className="relative">
                        <LockKeyhole size={17} className="auth-input-icon" aria-hidden="true" />
                        <input
                          id="password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={token ? 'new-password' : 'current-password'}
                          minLength={token ? 8 : undefined}
                          maxLength={256}
                          className="pl-10! pr-12!"
                          required
                        />
                        <button
                          type="button"
                          className="auth-password-toggle text-muted"
                          aria-label={showPassword ? t("Hide password") : t("Show password")}
                          onClick={() => setShowPassword((value) => !value)}
                        >
                          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                      {token && <p className="text-xs font-normal text-muted">{t("Use at least 8 characters.")}</p>}
                    </div>
                  </>
                )}
                <FormError>{t(error)}</FormError>
                <PrimaryButton type="submit" disabled={pending} className="auth-submit w-full">
                  {pending ? t("Please wait…") : reservation ? t("Submit request") : token ? t("Activate account") : t("Sign in")}
                  {!pending && <ArrowRight size={16} aria-hidden="true" />}
                </PrimaryButton>
              </form>
              <div className="auth-switch">
                {activeUser && (
                  <Link className="auth-link" to={activeUser.permissions?.portalAccess ? '/portal' : '/overview'}>
                    <ArrowLeft size={14} aria-hidden="true" /> {t("Workspace")}
                  </Link>
                )}
                {token ? (
                  <Link className="auth-link" to="/login" onClick={() => setError('')}>{t("Go to sign in")}</Link>
                ) : reservation ? (
                  <p>{t("Already have an account?")} <Link className="auth-link" to="/login" onClick={() => setError('')}>{t("Sign in")}</Link></p>
                ) : (
                  <p>
                    {t("New client?")}{' '}
                    <Link className="auth-link" to="/registration" onClick={() => setError('')}>
                      {t("Request a consultation")} <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </p>
                )}
              </div>
            </>
          )}
        </section>

        <footer className="auth-footer">© {new Date().getFullYear()} Shalom Solution</footer>
      </div>
    </main>
  );
}
