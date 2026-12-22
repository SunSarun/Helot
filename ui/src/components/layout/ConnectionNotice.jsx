import { useLayoutEffect, useRef } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { useNow } from '../../lib/useNow';

// A small notice at the top centre of the page while a signed-in session has lost the server. The page
// stays as it is, read-only: forms keep what was typed, and changes are locked until the connection is back.
// Both layouts render it right after the top bar; .connection-notice in index.css keeps it under the bar.
// The live region is always there, so the notice is announced once when it appears; the countdown is not.
export function ConnectionNotice() {
  const { changesLocked } = useCrm();
  return <div className="connection-notice" aria-live="polite">{changesLocked && <Notice />}</div>;
}

// Split out so the countdown only ticks while the notice is shown.
function Notice() {
  const { t } = useLanguage();
  const { checking, nextCheckAt, checkBackend } = useCrm();
  const now = useNow();
  const card = useRef(null);
  // Where the notice ends, so dialogs open below it rather than under it (.modal-overlay in index.css).
  useLayoutEffect(() => {
    const node = card.current;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(() => {
      const bottom = node.offsetParent.getBoundingClientRect().top + node.offsetTop + node.offsetHeight;
      root.setProperty('--connection-notice-bottom', `${Math.ceil(bottom)}px`);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      root.removeProperty('--connection-notice-bottom');
    };
  }, []);
  const seconds = Math.max(0, Math.ceil((nextCheckAt - now) / 1000));
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  const status = checking
    ? t('Checking the connection…')
    : offline
      ? t('Waiting for this device to come back online.')
      : seconds > 0 ? t`Next attempt in ${seconds} s.` : t('Reconnecting…');

  return (
    <div ref={card} className="flex items-start gap-3 rounded-xl border border-inverse-warning/30 bg-inverse px-4 py-3 text-sm text-white shadow-lg">
      <WifiOff size={18} className="mt-0.5 shrink-0 text-inverse-warning" aria-hidden="true" />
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
