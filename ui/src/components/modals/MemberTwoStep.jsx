import { useState } from 'react';
import { Link } from 'react-router';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { PrimaryButton, SecondaryButton, StatusBadge } from '../ui/Primitives';

// Whether someone uses two-step sign-in and, for an Administrator, resetting it when they lost their phone.
export default function MemberTwoStep({ member, own, client, onLeave }) {
  const { t } = useLanguage();
  const { resetTwoStep, saving } = useCrm();
  const [confirming, setConfirming] = useState(false);
  const note = member.twoStep ? 'If they lose their phone and recovery codes, reset it here.'
    : client ? 'Clients can turn it on in their own Settings.'
      : member.status === 'Invited' ? 'They set it up when they accept the invitation.' : 'They set it up the next time they sign in.';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge label={member.twoStep ? 'On' : client ? 'Off' : 'Not set up'} variant={member.twoStep ? 'Completed' : client ? 'Inactive' : 'Pending'} />
        {own ? <Link className="auth-link text-sm" to="/settings#two-step" onClick={onLeave}>{t('Change it in Settings')}</Link>
          : member.twoStep && !confirming && <SecondaryButton className="px-3 py-1.5" onClick={() => setConfirming(true)}>{t('Reset')}</SecondaryButton>}
      </div>
      {!own && !confirming && <p className="text-xs text-muted">{t(note)}</p>}
      {confirming && member.twoStep && (
        <div role="group" aria-label={t('Reset two-step sign-in')} className="space-y-3 rounded-lg border border-warning-line bg-warning-softer p-3">
          <p className="text-sm">
            {t(client ? 'They are signed out everywhere, and then sign in with only their password. Make sure it is really them asking.'
              : 'They are signed out everywhere, and set up a phone again when they sign in. Make sure it is really them asking.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton disabled={saving} onClick={async () => { if (await resetTwoStep(member.id)) setConfirming(false); }}>{t('Reset two-step sign-in')}</PrimaryButton>
            <SecondaryButton disabled={saving} onClick={() => setConfirming(false)}>{t('Cancel')}</SecondaryButton>
          </div>
        </div>
      )}
    </div>
  );
}
