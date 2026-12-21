import { useLanguage } from '../locales/language';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole, Mail, Send } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useCrm } from '../context/CrmContext';
import { SERVICE_CATALOG } from '../data/serviceCatalog';
import { PrimaryButton } from '../components/ui/Primitives';
import consultationPhoto from '../assets/signin-consultation.webp';

const fields = [
  ['firstName', 'First name', 'text', 'given-name'],
  ['lastName', 'Last name', 'text', 'family-name'],
  ['resEmail', 'Email address', 'email', 'email'],
  ['phoneNumber', 'Phone number', 'tel', 'tel'],
  ['companyName', 'Company', 'text', 'organization'],
  ['profession', 'Type of business', 'text', 'off'],
];

export default function AccessPage() {
  const { t, language } = useLanguage();
  const { loginWithCredentials, acceptInvitation, submitReservation, activeUser } = useCrm();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const token = params.get('invite');
  const reservation = location.pathname === '/registration' && !token;
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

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
        const user = token
          ? await acceptInvitation(token, form.password)
          : await loginWithCredentials(form.email, form.password);
        const target = location.state?.from;
        const home = user.permissions?.portalAccess ? '/portal' : '/overview';
        navigate(target?.startsWith('/') && !target.startsWith('//') ? target : home, { replace: true });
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
      <div className="auth-photo" style={{ '--signin-photo': `url("${consultationPhoto}")` }}>
        <p>{t('Tax and client services')}</p>
      </div>
      <div className="auth-content">
        <section className={`auth-form ${reservation ? 'auth-form-wide' : ''}`} aria-labelledby="auth-title">
          <div className="auth-wordmark">
            <span className="auth-wordmark-icon"><img src="/logo-white.png" alt="" width="30" height="30" /></span>
            <div>
              <p className="font-bold leading-tight">Shalom Solution</p>
              <p className="mt-0.5 text-xs text-[#665D74]">{t('CRM Workspace')}</p>
            </div>
          </div>
          {reservation && confirmation ? (
            <div className="space-y-4">
              <CheckCircle2 className="text-[#1E6F43]" aria-hidden="true" />
              <h1 id="auth-title">{t("Consultation requested")}</h1>
              <p>{t`We received your request for ${t(confirmation.serviceInterest)}. Your reference is ${confirmation.referenceId}.`}</p>
              {confirmation.telegramLink && (
                <div className="space-y-2 rounded-xl bg-[#E4EFFB] p-4 text-sm text-[#245888]">
                  <p className="font-bold">{t("Get updates on Telegram")}</p>
                  <p>{t("Open our Telegram bot and press Start. We will send news about your consultation there.")}</p>
                  <a className="inline-flex items-center gap-1.5 font-semibold underline" href={confirmation.telegramLink} target="_blank" rel="noopener noreferrer">
                    <Send size={15} aria-hidden="true" />{t("Open Telegram")}
                  </a>
                </div>
              )}
              <Link className="auth-link" to="/login">{t("Go to sign in")}</Link>
            </div>
          ) : (
            <>
              <h1 id="auth-title">{t(title)}</h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#665D74]">
                {token ? t("Set a password to activate your workspace account.") :
                  reservation ? t("Tell us how we can help your business.") : t("Use your staff or client account to sign in.")}
              </p>
              <form className="mt-7 grid gap-5" onSubmit={submit} key={location.pathname + Boolean(token)}>
                {reservation ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {fields.map(([name, label, type, autoComplete], index) => (
                        <label className="auth-field" key={name}>
                          {t(label)}
                          <input name={name} type={type} autoComplete={autoComplete} required={index < 4} maxLength={200} />
                        </label>
                      ))}
                    </div>
                    <label className="auth-field">
                      {t("Service")}
                      <select name="serviceInterest" required defaultValue="">
                        <option value="" disabled>{t("Select a service")}</option>
                        {SERVICE_CATALOG.map((service) => <option key={service.id} value={service.name}>{t(service.name)}</option>)}
                      </select>
                    </label>
                    <label className="auth-field">
                      {t("How can we help?")}
                      <textarea name="message" rows={4} maxLength={2000} />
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
                          className="auth-password-toggle text-[#665D74]"
                          aria-label={showPassword ? t("Hide password") : t("Show password")}
                          onClick={() => setShowPassword((value) => !value)}
                        >
                          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                      {token && <p className="font-normal text-xs text-[#665D74]">{t("Use at least 8 characters.")}</p>}
                    </div>
                  </>
                )}
                {error && <p role="alert" className="rounded-lg bg-[#FCE9ED] p-3 text-sm text-[#A42843]">{t(error)}</p>}
                <PrimaryButton type="submit" disabled={pending} className="auth-submit mt-1 w-full">
                  {pending ? t("Please wait…") : reservation ? t("Submit request") : token ? t("Activate account") : t("Sign in")}
                  {!pending && <ArrowRight size={16} aria-hidden="true" />}
                </PrimaryButton>
              </form>
              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE9F1] pt-5 text-sm">
                {activeUser && <Link className="auth-link" to={activeUser.permissions?.portalAccess ? '/portal' : '/overview'}><ArrowLeft size={14} /> {t("Workspace")}</Link>}
                {reservation || token ? (
                  <Link className="auth-link" to="/login" onClick={() => setError('')}>{t("Go to sign in")}</Link>
                ) : (
                  <Link className="auth-link" to="/registration" onClick={() => setError('')}>
                    {t("Request a consultation")} <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
