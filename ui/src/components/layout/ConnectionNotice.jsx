import { RefreshCw, WifiOff } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { useNow } from '../../lib/useNow';

// A small notice in the toast corner while a signed-in session has lost the server. The page stays
// as it is, read-only: forms keep what was typed, and changes are locked until the connection is back.
// It sits in the toast stack, whose aria-live announces it once; the countdown is not announced.
export function ConnectionNotice() {
  const { changesLocked } = useCrm();
  return changesLocked ? <Notice /> : null;
}

// Split out so the countdown only ticks while the notice is shown.
function Notice() {
  const { t } = useLanguage();
  const { checking, nextCheckAt, checkBackend } = useCrm();
  const now = useNow();
  const seconds = Math.max(0, Math.ceil((nextCheckAt - now) / 1000));
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  const status = checking
    ? t('Checking the connection…')
    : offline
      ? t('Waiting for this device to come back online.')
      : seconds > 0 ? t`Next attempt in ${seconds} s.` : t('Reconnecting…');

  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-300/30 bg-[#261B30] px-4 py-3 text-sm text-white shadow-lg">
      <WifiOff size={18} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t('Connection lost')}</p>
        <p className="text-white/80">{t('Changes are locked until the connection is back.')}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-white/60">
          <span className="tabular-nums" aria-live="off">{status}</span>
          <button type="button" onClick={checkBackend} disabled={checking}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-white hover:underline disabled:cursor-default disabled:no-underline disabled:opacity-50">
            <RefreshCw size={12} className={checking ? 'animate-spin' : ''} aria-hidden="true" />
            {t('Retry now')}
          </button>
        </p>
      </div>
    </div>
  );
}
