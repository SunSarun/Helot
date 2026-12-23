import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ShieldAlert, X } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { closeTwoStepAlert, twoStepAlertClosed } from '../../lib/twoStep';
import { useLanguage } from '../../locales/language';

// A slim bar under the top bar for everyone who signs in with only a password: staff who have not set up two-step
// sign-in yet, and clients, who may choose. It leads to the set-up in Settings, where it steps aside, and is gone
// once two-step sign-in is on. Closed, it comes back the next day. Both layouts render it before the page.
export function TwoStepAlert() {
  const { t } = useLanguage();
  const { activeUser } = useCrm();
  const { pathname, hash } = useLocation();
  const [closed, setClosed] = useState(() => twoStepAlertClosed(activeUser.id));
  const settings = activeUser.permissions.portalAccess ? '/portal/settings' : '/settings';
  if (activeUser.twoStep !== false || closed || (pathname === settings && hash === '#two-step')) return null;

  return (
    <aside aria-label={t('Two-step sign-in')}
      className="two-step-alert flex items-center gap-2 border-b border-warning-line bg-warning-softer text-[13px] text-warning-strong sm:gap-3">
      <ShieldAlert size={17} className="shrink-0 text-warning" aria-hidden="true" />
      <p className="min-w-0">{t('Protect your account: two-step sign-in (MFA) is not set up.')}</p>
      <Link to={`${settings}#two-step`} aria-label={t('Set up two-step sign-in')}
        className="shrink-0 rounded-lg border border-warning-line bg-surface px-2.5 py-1.5 text-xs font-semibold hover:bg-warning-soft">
        {t('Set up')}
      </Link>
      <button type="button" aria-label={t('Remind me tomorrow')} title={t('Remind me tomorrow')}
        className="-mr-1.5 ml-auto grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-warning-soft"
        onClick={() => { closeTwoStepAlert(activeUser.id); setClosed(true); }}>
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  );
}
