import { Activity, useEffect, useRef, useState } from 'react';
import { AppWindow, Building2, Link2, KeyRound, Monitor, Moon, Send, Server, SlidersHorizontal, Sun, UserRound, UsersRound } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { LanguageSelect } from '../locales/LanguageSelect';
import { useLanguage } from '../locales/language';
import ReceiptLinkSettings from './ReceiptLinkSettings';
import EmailConnectionSettings from './EmailConnectionSettings';
import TelegramSettings from './TelegramSettings';
import TelegramMiniAppSettings from './TelegramMiniAppSettings';
import PortalCompanyDetails from './portal/PortalCompanyDetails';
import PortalColleagues from './portal/PortalColleagues';
import { Link, useLocation, useNavigate } from 'react-router';
import { AvatarMonogram, PageHeader, PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const themes = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

const workFields = [
  { name: 'jobTitle', label: 'Job title', maxLength: 120, autoComplete: 'organization-title' },
  { name: 'organization', label: 'Organization', maxLength: 160, autoComplete: 'organization' },
];

const addressFields = [
  { name: 'streetAddress', label: 'Street address', maxLength: 200, autoComplete: 'address-line1' },
  { name: 'city', label: 'City', maxLength: 100, autoComplete: 'address-level2' },
  { name: 'province', label: 'Province or region', maxLength: 100, autoComplete: 'address-level1' },
  { name: 'postalCode', label: 'Postal code', maxLength: 24, autoComplete: 'postal-code' },
  { name: 'country', label: 'Country', maxLength: 100, autoComplete: 'country-name' },
];

function ProfilePicture() {
  const { t } = useLanguage();
  const { activeUser, saving, updateOwnPhoto } = useCrm();
  const input = useRef(null);
  const photo = activeUser.settings.profilePhoto;

  function upload(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (file) updateOwnPhoto(file);
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 border-b border-[#ECE9F1] pb-4">
      <AvatarMonogram initials={activeUser.initials} src={photo} size="lg" />
      <div className="min-w-0 space-y-2">
        <p className="text-sm font-semibold">{t('Profile picture')}</p>
        <p className="text-xs text-[#766E84]">{t('JPG, PNG, or WebP, up to 5 MB.')}</p>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={saving} onChange={upload} />
          <SecondaryButton disabled={saving} onClick={() => input.current?.click()}>
            {t(photo ? 'Change picture' : 'Upload picture')}
          </SecondaryButton>
          {photo && <SecondaryButton disabled={saving} onClick={() => updateOwnPhoto(null)}>{t('Remove picture')}</SecondaryButton>}
        </div>
      </div>
    </div>
  );
}

function ProfileForm() {
  const { t } = useLanguage();
  const { activeUser, saving, updateOwnSettings } = useCrm();
  const [draft, setDraft] = useState({});
  const [password, setPassword] = useState('');
  const saved = { ...activeUser.settings, email: activeUser.email };
  const values = { ...saved, ...draft };
  const changes = Object.fromEntries(Object.entries(draft)
    .map(([field, value]) => [field, field === 'email' ? value.trim().toLowerCase() : value.trim()])
    .filter(([field, value]) => value !== saved[field]));
  const emailChanged = Object.hasOwn(changes, 'email');
  const fieldProps = (key) => ({
    name: key, value: values[key] ?? '', disabled: saving,
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
  });
  const profileField = ({ name, label, ...attributes }) => (
    <label className={name === 'streetAddress' ? 'auth-field sm:col-span-2' : 'auth-field'} key={name}>
      {t(label)}
      <input {...fieldProps(name)} {...attributes} />
    </label>
  );

  async function submit(event) {
    event.preventDefault();
    const payload = emailChanged ? { ...changes, currentPassword: password } : changes;
    if (await updateOwnSettings(payload, 'Profile saved.')) {
      setDraft({});
      setPassword('');
    }
  }

  return (
    <>
      <ProfilePicture />
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {profileField({ name: 'fullName', label: 'Full name', required: true, maxLength: 160, autoComplete: 'name' })}
          {profileField({ name: 'displayName', label: 'Display name', required: true, maxLength: 100, autoComplete: 'nickname' })}
          {workFields.map(profileField)}
          {profileField({ name: 'contactEmail', label: 'Contact email', type: 'email', maxLength: 254, autoComplete: 'email' })}
          {profileField({ name: 'phone', label: 'Phone number', type: 'tel', maxLength: 40, autoComplete: 'tel' })}
        </div>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">{t('Mailing address')}</legend>
          {addressFields.map(profileField)}
        </fieldset>
        <label className="auth-field">{t('Sign-in email')}
          <input {...fieldProps('email')} type="email" required maxLength={254} autoComplete="username" />
        </label>
        {emailChanged && (
          <label className="auth-field">{t('Current password')}
            <input type="password" required maxLength={256} autoComplete="current-password"
              value={password} disabled={saving} onChange={(event) => setPassword(event.target.value)} />
            <span className="text-xs font-normal text-[#766E84]">{t('Confirm your password to change your sign-in email.')}</span>
          </label>
        )}
        <PrimaryButton type="submit" disabled={saving || !Object.keys(changes).length}>{t('Save profile')}</PrimaryButton>
      </form>
    </>
  );
}

function Preferences() {
  const { t } = useLanguage();
  const { activeUser, saving, updateOwnSettings } = useCrm();
  return (
    <>
      <fieldset disabled={saving}>
        <legend className="mb-2 text-sm font-semibold">{t('Appearance')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {themes.map(({ value, label, icon: Icon }) => (
            <label className="settings-theme-choice" key={value}>
              <input className="sr-only" type="radio" name="theme" value={value}
                checked={activeUser.settings.theme === value}
                onChange={() => updateOwnSettings({ theme: value }, 'Appearance saved.')} />
              <Icon size={21} aria-hidden="true" />
              <span>{t(label)}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-[#766E84]">{t('System follows your device appearance.')}</p>
      </fieldset>
      <div className="mt-6 border-t border-[#ECE9F1] pt-5">
        <label htmlFor="settings-language" className="mb-2 block text-sm font-semibold">{t('Language')}</label>
        <LanguageSelect disabled={saving} onChange={(language) => updateOwnSettings({ language }, 'Language saved.')} />
      </div>
    </>
  );
}

function PasswordForm() {
  const { t } = useLanguage();
  const { saving, updateOwnSettings } = useCrm();
  const [mismatch, setMismatch] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { currentPassword, newPassword, confirmation } = Object.fromEntries(new FormData(form));
    if (newPassword !== confirmation) {
      setMismatch(true);
      form.elements.confirmation.focus();
      return;
    }
    if (await updateOwnSettings({ currentPassword, newPassword }, 'Password changed.')) form.reset();
  }

  return (
    <>
      <form className="space-y-4" onSubmit={submit} onChange={() => setMismatch(false)}>
        <label className="auth-field">{t('Current password')}
          <input name="currentPassword" type="password" autoComplete="current-password" required maxLength={256} disabled={saving} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="auth-field">{t('New password')}
            <input name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={256} disabled={saving} />
          </label>
          <label className="auth-field">{t('Confirm new password')}
            <input name="confirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={256}
              disabled={saving} aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'password-mismatch' : undefined} />
          </label>
        </div>
        {mismatch && <p role="alert" id="password-mismatch" className="text-sm text-[#A42843]">{t('The new passwords do not match.')}</p>}
        <p className="text-xs text-[#766E84]">{t('Use at least 8 characters. Changing your password signs out your other sessions.')}</p>
        <PrimaryButton type="submit" disabled={saving}>{t('Update password')}</PrimaryButton>
      </form>
    </>
  );
}

export default function SettingsPage() {
  const { t } = useLanguage();
  const { activeUser } = useCrm();
  const { portalAccess, billingManage, userAdmin } = activeUser.permissions;
  const { hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { window.scrollTo(0, 0); }, [hash]);
  const sections = [
    { id: 'profile', label: 'Personal profile', icon: UserRound, content: <ProfileForm /> },
    { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal, content: <Preferences /> },
    { id: 'password', label: 'Change password', icon: KeyRound, content: <PasswordForm /> },
    portalAccess && { id: 'company', label: 'Company details', icon: Building2, content: <PortalCompanyDetails /> },
    portalAccess && {
      id: 'colleagues', label: 'Colleagues', icon: UsersRound, content: <PortalColleagues />,
      description: 'People from your company who can sign in to this portal. The admin manages who can.',
    },
    (billingManage || portalAccess) && {
      id: 'receipt-links', label: 'Receipt link sharing', icon: Link2,
      content: <ReceiptLinkSettings canEditPolicy={Boolean(billingManage)} />,
    },
    userAdmin && {
      id: 'campaign-connections', label: 'Telegram bot', icon: Send, content: <TelegramSettings />,
      description: 'Sends Telegram campaigns to people who pressed Start in your bot.',
    },
    userAdmin && {
      id: 'telegram-app', label: 'Telegram Mini App', icon: AppWindow, content: <TelegramMiniAppSettings />,
      description: 'Clients and staff open the CRM inside Telegram from the bot’s menu button.',
    },
    userAdmin && {
      id: 'mail', label: 'Mailbox server (Stalwart)', icon: Server, content: <EmailConnectionSettings />,
      description: 'Your self-hosted mailbox. Sends Email campaigns over SMTP.',
    },
  ].filter(Boolean);
  const current = sections.find(({ id }) => id === hash.slice(1)) || sections[0];

  return (
    <div className="mx-auto max-w-5xl space-y-4" key={activeUser.id}>
      <PageHeader title={t('Settings')} />
      <div className="grid items-start gap-3 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-5">
        <nav aria-label={t('Settings')} className="hidden space-y-1 rounded-xl border border-[#ECE9F1] bg-white p-2 md:block">
          {sections.map(({ id, label, icon: Icon }) => (
            <Link key={id} to={'#' + id} aria-current={id === current.id ? 'page' : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold ${id === current.id
                ? 'bg-plum-100 text-plum-700' : 'text-[#665D74] hover:bg-plum-50'}`}>
              <Icon size={17} className="shrink-0" aria-hidden="true" />{t(label)}
            </Link>
          ))}
        </nav>
        <select aria-label={t('Settings')} value={current.id} onChange={(event) => navigate('#' + event.target.value)}
          className="w-full rounded-lg border border-[#ECE9F1] bg-white px-3 py-2.5 text-sm font-semibold md:hidden">
          {sections.map(({ id, label }) => <option key={id} value={id}>{t(label)}</option>)}
        </select>
        <section className="settings-panel min-w-0 rounded-xl border border-[#ECE9F1] bg-white p-4 sm:p-5">
          <h2 className="mb-4 hidden text-lg font-semibold md:block">{t(current.label)}</h2>
          {current.description && <p className="mb-4 text-sm text-[#665D74]">{t(current.description)}</p>}
          {sections.map(({ id, content }) => (
            <Activity key={id} mode={current.id === id ? 'visible' : 'hidden'}>{content}</Activity>
          ))}
        </section>
      </div>
    </div>
  );
}
