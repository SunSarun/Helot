import { useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, Clock3, ShieldCheck, XCircle } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { CONTACT_FIELDS, FIELD_LABELS, LEGAL_FIELDS, requestDay } from '../../lib/companyDetails';
import { AvatarMonogram, PrimaryButton, SecondaryButton } from '../../components/ui/Primitives';
import LogoPicker from '../../components/ui/LogoPicker';
import { initialsOf } from '../../lib/avatars';

// Portal Settings: the customer's company details. Contact details save at once;
// legal details become one request that staff approve before it reaches the record.
// Only the company admin (the primary contact's login) changes them; users read them.
export default function PortalCompanyDetails() {
  const { t, formatDate } = useLanguage();
  const { activeUser, company, profileRequest, updateCompanyProfile, updateCompanyLogo, cancelProfileRequest, saving } = useCrm();
  const [draft, setDraft] = useState({});
  if (!company) return <p className="text-sm text-[#665D74]">{t('Your account is not linked to a company yet.')}</p>;
  const admin = activeUser.companyRole === 'Admin';

  const pending = profileRequest?.status === 'Pending' ? profileRequest.changes : {};
  // The form shows what the customer asked for, so a waiting change stays visible while it is reviewed.
  const saved = { ...company, ...pending };
  const values = { ...saved, ...draft };
  const changes = Object.fromEntries(Object.entries(draft)
    .map(([field, value]) => [field, value.trim()])
    .filter(([field, value]) => value !== saved[field]));
  const forReview = LEGAL_FIELDS.some(({ name }) => Object.hasOwn(changes, name) && changes[name] !== company[name]);

  async function submit(event) {
    event.preventDefault();
    const message = forReview ? 'Saved. Changes to legal details were sent to our team for review.' : 'Company details saved.';
    if (await updateCompanyProfile(changes, message)) setDraft({});
  }

  const field = ({ name, label, wide, ...attributes }) => (
    <label key={name} className={`auth-field ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="flex flex-wrap items-center gap-x-2">
        {t(label)}
        {Object.hasOwn(pending, name) && <span className="text-[11px] font-semibold text-[#9A6314]">{t('Waiting for review')}</span>}
      </span>
      <input name={name} value={values[name] ?? ''} disabled={saving} {...attributes}
        onChange={(event) => setDraft({ ...draft, [name]: event.target.value })} />
    </label>
  );

  return (
    <div className="space-y-5">
      <div role="note" className="flex items-start gap-2.5 rounded-xl bg-[#F8F7FA] p-4 text-sm text-[#4E465C]">
        <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#5B2B79]" aria-hidden="true" />
        <p>
          {admin ? <>
            {t('You are your company’s admin, so you can change these details.')}{' '}
            <Link to="#colleagues" className="font-semibold text-[#401457] underline-offset-4 hover:underline">{t('Hand the role to a colleague in Colleagues.')}</Link>
          </> : company.adminName ? t`Only your company admin, ${company.adminName}, can change company details.`
            : t('Only your company admin can change company details. Your company has no admin yet: ask our team to set one up.')}
        </p>
      </div>
      <div className="border-b border-[#ECE9F1] pb-5">
        {admin ? <LogoPicker initials={initialsOf(company.companyName)} logo={company.logo} disabled={saving} onChange={updateCompanyLogo} /> : (
          <div className="flex items-center gap-4">
            <AvatarMonogram initials={initialsOf(company.companyName)} src={company.logo} size="lg" />
            <p className="text-sm font-semibold text-[#1E1926]">{t('Company logo')}</p>
          </div>
        )}
      </div>
      {profileRequest?.status === 'Pending' && (
        <div role="status" className="rounded-xl border border-[#F0DDB4] bg-[#FFFBF3] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#76480D]">
            <Clock3 size={16} aria-hidden="true" />{t('Waiting for review')}
          </p>
          <p className="mt-1 text-xs text-[#76480D]">
            {t`${profileRequest.requestedBy} asked on ${requestDay(formatDate, profileRequest.requestedAt)}. Our team checks legal details before they appear on your records.`}
          </p>
          <dl className="mt-3 space-y-1.5 text-xs">
            {Object.entries(pending).map(([name, value]) => (
              <div key={name} className="flex flex-wrap gap-x-2">
                <dt className="font-semibold text-[#76480D]">{t(FIELD_LABELS[name])}:</dt>
                <dd className="min-w-0 break-words text-[#2D2638]">
                  <span className="line-through decoration-[#B99B66]">{company[name] || '—'}</span>
                  {' → '}<span className="font-semibold">{value || '—'}</span>
                </dd>
              </div>
            ))}
          </dl>
          {admin && (
            <SecondaryButton className="mt-3" disabled={saving} onClick={() => { setDraft({}); cancelProfileRequest(); }}>
              {t('Withdraw request')}
            </SecondaryButton>
          )}
        </div>
      )}
      {profileRequest?.status === 'Declined' && (
        <div role="status" className="rounded-xl border border-[#F4C4CF] bg-[#FCE9ED] p-4 text-xs text-[#A42843]">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <XCircle size={16} aria-hidden="true" />{t`Your change request was declined on ${requestDay(formatDate, profileRequest.decidedAt)}.`}
          </p>
          {profileRequest.response && <p className="mt-1 whitespace-pre-line break-words">{t`Reply from our team: ${profileRequest.response}`}</p>}
        </div>
      )}
      {profileRequest?.status === 'Approved' && (
        <p role="status" className="flex items-center gap-2 text-xs font-semibold text-[#1E6F43]">
          <CheckCircle2 size={15} aria-hidden="true" />{t`Your last change request was approved on ${requestDay(formatDate, profileRequest.decidedAt)}.`}
        </p>
      )}

      <form onSubmit={submit} className={`space-y-6 ${admin ? '' : 'read-only-fields'}`}>
        <fieldset disabled={!admin} className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-semibold">{t('Legal details')}</legend>
          <p className="-mt-2 text-xs text-[#766E84] sm:col-span-2">{t('Changes are checked by our team before they take effect.')}</p>
          {LEGAL_FIELDS.map(field)}
        </fieldset>
        <fieldset disabled={!admin} className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-semibold">{t('Contact details')}</legend>
          <p className="-mt-2 text-xs text-[#766E84] sm:col-span-2">{t('Changes save right away.')}</p>
          {CONTACT_FIELDS.map(field)}
        </fieldset>
        {admin && <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton type="submit" disabled={saving || !Object.keys(changes).length}>
            {t(forReview ? 'Save and send for review' : 'Save company details')}
          </PrimaryButton>
          {Object.keys(draft).length > 0 && (
            <SecondaryButton disabled={saving} onClick={() => setDraft({})}>{t('Discard changes')}</SecondaryButton>
          )}
        </div>}
      </form>
    </div>
  );
}
