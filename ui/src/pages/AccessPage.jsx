import { useLanguage } from '../locales/language';
import { LanguageSelect } from '../locales/LanguageSelect';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useCrm } from '../context/CrmContext';
import { SERVICE_CATALOG } from '../data/serviceCatalog';
import { PrimaryButton } from '../components/ui/Primitives';
import logo from '../assets/logo.webp';

const fields = [
  ['firstName', 'First name', 'text', 'given-name'],
  ['lastName', 'Last name', 'text', 'family-name'],
  ['resEmail', 'Email address', 'email', 'email'],
  ['phoneNumber', 'Phone number', 'tel', 'tel'],
  ['companyName', 'Company', 'text', 'organization'],
  ['profession', 'Type of business', 'text', 'off'],
];

export default function AccessPage() {
  const { t } = useLanguage();
  const { loginWithCredentials, acceptInvitation, submitReservation, activeUser, connection, refresh } = useCrm();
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
        setConfirmation(await submitReservation(form));
      } else {
        if (token) await acceptInvitation(token, form.password);
        else await loginWithCredentials(form.email, form.password);
        const target = location.state?.from;
        navigate(target?.startsWith('/') && !target.startsWith('//') ? target : '/overview', { replace: true });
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
      <div className="auth-brand">
        <img src="/logo-white.png" alt="" />
        <div>
          <p className="text-xl font-semibold">Shalom Solution</p>
          <p className="text-sm text-white/75">{t("Client relationship management")}</p>
        </div>
      </div>
      <div className="auth-content">
        <section className={`auth-card ${reservation ? 'auth-card-wide' : ''}`}>
          <div className="mb-5 flex justify-end"><LanguageSelect /></div>
          <img src={logo} alt="Shalom Solution" className="w-14 h-14 object-contain mb-6 sm:hidden" />
          {confirmation ? (
            <div className="space-y-4">
              <CheckCircle2 className="text-[#1E6F43]" />
              <h1>{t("Consultation requested")}</h1>
              <p>{t`We received your request for ${t(confirmation.serviceInterest)}. Your reference is ${confirmation.referenceId}.`}</p>
              <Link className="auth-link" to="/login">{t("Go to sign in")}</Link>
            </div>
          ) : (
            <>
              <h1>{t(title)}</h1>
              <p className="mt-2 text-sm text-[#665D74]">
                {token ? t("Set a password to activate your workspace account.") :
                  reservation ? t("Tell us how we can help your business.") : t("Use your work email to access the CRM.")}
              </p>
              {connection === 'unavailable' && (
                <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FBF0DC] p-3 text-sm text-[#76480D]">
                  {t('We couldn’t connect to the workspace.')}
                  <button type="button" className="font-semibold underline" onClick={refresh}>{t('Retry')}</button>
                </div>
              )}
              <form className="mt-7 grid gap-4" onSubmit={submit} key={location.pathname + Boolean(token)}>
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
                        {t("Work email")}
                        <input name="email" type="email" autoComplete="username" required maxLength={254} />
                      </label>
                    )}
                    <div className="auth-field">
                      <label htmlFor="password">{token ? t("New password") : t("Password")}</label>
                      <div className="relative">
                        <input
                          id="password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={token ? 'new-password' : 'current-password'}
                          minLength={token ? 12 : undefined}
                          maxLength={256}
                          className="pr-12!"
                          required
                        />
                        <button
                          type="button"
                          className="absolute inset-y-0 right-0 px-3 text-[#665D74]"
                          aria-label={showPassword ? t("Hide password") : t("Show password")}
                          onClick={() => setShowPassword((value) => !value)}
                        >
                          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                      {token && <p className="font-normal text-xs text-[#665D74]">{t("Use at least 12 characters.")}</p>}
                    </div>
                  </>
                )}
                {error && <p role="alert" className="rounded-lg bg-[#FCE9ED] p-3 text-sm text-[#A42843]">{t(error)}</p>}
                <PrimaryButton type="submit" disabled={pending} className="w-full mt-2">
                  {pending ? t("Please wait…") : reservation ? t("Submit request") : token ? t("Activate account") : t("Sign in")}
                  {!pending && <ArrowRight size={16} />}
                </PrimaryButton>
              </form>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE9F1] pt-5 text-sm">
                {activeUser && <Link className="auth-link" to="/overview"><ArrowLeft size={14} /> {t("Workspace")}</Link>}
                {reservation || token ? (
                  <Link className="auth-link" to="/login" onClick={() => setError('')}>{t("Go to sign in")}</Link>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-[#665D74]"><LockKeyhole size={14} /> {t("Staff access")}</span>
                    <Link className="auth-link" to="/registration" onClick={() => setError('')}>{t("Request a consultation")}</Link>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
