import { useRef, useState } from 'react';
import { KeyRound, Monitor, Moon, SlidersHorizontal, Sun, UserRound } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { LanguageSelect } from '../locales/LanguageSelect';
import { useLanguage } from '../locales/language';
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

function SettingsSection({ icon: Icon, title, children }) {
  return (
    <section className="rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
      <h2 className="mb-5 flex items-center gap-2.5 text-lg font-semibold">
        <Icon className="text-[#5E257E]" size={19} aria-hidden="true" />{title}
      </h2>
      {children}
    </section>
  );
}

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
    <div className="mb-5 flex flex-wrap items-center gap-4 border-b border-[#ECE9F1] pb-5">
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
    <SettingsSection icon={UserRound} title={t('Personal profile')}>
      <ProfilePicture />
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {profileField({ name: 'fullName', label: 'Full name', required: true, maxLength: 160, autoComplete: 'name' })}
          {profileField({ name: 'displayName', label: 'Display name', required: true, maxLength: 100, autoComplete: 'nickname' })}
          {workFields.map(profileField)}
          {profileField({ name: 'contactEmail', label: 'Contact email', type: 'email', maxLength: 254, autoComplete: 'email' })}
          {profileField({ name: 'phone', label: 'Phone number', type: 'tel', maxLength: 40, autoComplete: 'tel' })}
        </div>
        <fieldset className="grid gap-4 sm:grid-cols-2">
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
    </SettingsSection>
  );
}

function Preferences() {
  const { t } = useLanguage();
  const { activeUser, saving, updateOwnSettings } = useCrm();
  return (
    <SettingsSection icon={SlidersHorizontal} title={t('Preferences')}>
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
    </SettingsSection>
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
    <SettingsSection icon={KeyRound} title={t('Change password')}>
      <form className="space-y-4" onSubmit={submit} onChange={() => setMismatch(false)}>
        <label className="auth-field">{t('Current password')}
          <input name="currentPassword" type="password" autoComplete="current-password" required maxLength={256} disabled={saving} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="auth-field">{t('New password')}
            <input name="newPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={256} disabled={saving} />
          </label>
          <label className="auth-field">{t('Confirm new password')}
            <input name="confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={256}
              disabled={saving} aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'password-mismatch' : undefined} />
          </label>
        </div>
        {mismatch && <p role="alert" id="password-mismatch" className="text-sm text-[#A42843]">{t('The new passwords do not match.')}</p>}
        <p className="text-xs text-[#766E84]">{t('Use at least 12 characters. Changing your password signs out your other sessions.')}</p>
        <PrimaryButton type="submit" disabled={saving}>{t('Update password')}</PrimaryButton>
      </form>
    </SettingsSection>
  );
}

export default function SettingsPage() {
  const { t } = useLanguage();
  const { activeUser } = useCrm();
  return (
    <div className="mx-auto max-w-5xl space-y-6" key={activeUser.id}>
      <PageHeader title={t('Settings')} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(18rem,1fr)]">
        <div className="grid gap-5">
          <ProfileForm />
          <PasswordForm />
        </div>
        <Preferences />
      </div>
    </div>
  );
}
