import { useState } from 'react';
import { Check, Copy, RefreshCw, WifiOff } from 'lucide-react';
import { useLanguage } from '../locales/language';
import { useCrm } from '../context/CrmContext';
import { PrimaryButton } from '../components/ui/Primitives';
import { useNow } from '../lib/useNow';

// What each failed check most likely means. The log stays in this browser only.
const REASONS = {
  ok: 'Connected to the server.',
  offline: 'This device is offline.',
  network: 'The server could not be reached.',
  timeout: 'The server did not answer in time.',
  proxy: 'The web server is running, but the CRM server is not responding.',
  'gateway-timeout': 'The CRM server took too long to respond.',
  database: 'The CRM server is running, but its database is not ready.',
  'not-crm': 'The address answered, but not as the CRM server.',
  http: 'The server returned an error.',
};

const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Shown only while nobody is signed in. A signed-in session keeps its workspace on screen
// with ConnectionNotice, and changes locked, until the connection is back.
export default function ServiceUnavailablePage({ onRetry }) {
  const { t } = useLanguage();
  const { checking, nextCheckAt, connectionLog, backendStatus } = useCrm();
  const now = useNow();
  const [copied, setCopied] = useState(false);

  const failures = connectionLog.filter((entry) => !entry.ok);
  const lastSuccess = connectionLog.find((entry) => entry.ok && entry.source === 'health');
  // The outage started at the oldest failure after the last successful check.
  const outage = connectionLog.slice(0, lastSuccess ? connectionLog.indexOf(lastSuccess) : undefined).filter((entry) => !entry.ok);
  const since = outage.length ? Date.parse(outage[outage.length - 1].at) : 0;
  const seconds = Math.max(0, Math.ceil((nextCheckAt - now) / 1000));
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  const describe = (entry) => {
    const text = t(REASONS[entry.reason] || REASONS.http);
    const where = entry.source === 'workspace' ? t('Loading the workspace') : t('Health check');
    return `${where}: ${text}${entry.status && !entry.ok ? ` (HTTP ${entry.status})` : ''}`;
  };
  const duration = (ms) => {
    const total = Math.floor(ms / 1000);
    return total < 60 ? t`${total} s` : t`${Math.floor(total / 60)} min ${total % 60} s`;
  };

  async function copyLog() {
    const lines = connectionLog.map((entry) => `${entry.at}  ${describe(entry)}${entry.ms != null ? `  ${entry.ms} ms` : ''}`);
    try {
      await navigator.clipboard.writeText([`${location.origin} — ${navigator.userAgent}`, ...lines].join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const status = checking
    ? t('Checking the connection…')
    : offline
      ? t('Waiting for this device to come back online.')
      : seconds > 0 ? t`Reconnecting automatically. Next attempt in ${seconds} s.` : t('Reconnecting…');

  return (
    <main className="workspace-shell items-center justify-center p-5">
      <section className="auth-card service-unavailable" aria-labelledby="service-unavailable-title">
        <div className="text-center">
          <p className="mb-2 text-sm font-semibold text-[#5E257E]">503</p>
          <h1 id="service-unavailable-title">{t('Service unavailable')}</h1>
          <p className="mt-3 text-sm text-[#665D74]">{t('We couldn’t connect to the server. Please try again in a moment.')}</p>
        </div>

        <div className="mt-6 rounded-xl border border-[#ECE9F1] bg-[#F8F7FA] p-4" role="status" aria-live="polite">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#1E1926]">
            {offline
              ? <WifiOff size={16} className="shrink-0 text-[#A42843]" aria-hidden="true" />
              : <RefreshCw size={16} className={`shrink-0 text-[#5E257E] ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />}
            <span>{status}</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            <dt className="text-[#766E84]">{t('Failed attempts')}</dt>
            <dd className="text-right font-semibold tabular-nums text-[#1E1926]">{outage.length}</dd>
            <dt className="text-[#766E84]">{t('Unavailable for')}</dt>
            <dd className="text-right font-semibold tabular-nums text-[#1E1926]">{since ? duration(now - since) : '—'}</dd>
            <dt className="text-[#766E84]">{t('Last connected')}</dt>
            <dd className="text-right font-semibold tabular-nums text-[#1E1926]">{lastSuccess ? clock(lastSuccess.at) : t('Not in this session')}</dd>
            <dt className="text-[#766E84]">{t('Server')}</dt>
            <dd className="text-right font-semibold text-[#1E1926]">{backendStatus === 'online' ? t('Online') : t('Not responding')}</dd>
          </dl>
          <PrimaryButton className="mt-4 w-full" onClick={onRetry} disabled={checking}>{t('Retry now')}</PrimaryButton>
        </div>

        <details className="mt-4 rounded-xl border border-[#ECE9F1]" open={failures.length > 0}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#1E1926]">
            {t`Connection log (${connectionLog.length})`}
          </summary>
          <div className="border-t border-[#F1EFF5] px-4 py-3">
            {connectionLog.length ? (
              <ol className="max-h-56 space-y-2 overflow-y-auto pr-1 text-xs leading-snug">
                {connectionLog.map((entry) => (
                  <li key={entry.id} className="flex gap-2">
                    <time dateTime={entry.at} className="shrink-0 font-mono text-[11px] leading-[1.45] tabular-nums text-[#766E84]">{clock(entry.at)}</time>
                    <span className={entry.ok ? 'text-[#1E6F43]' : 'text-[#A42843]'}>
                      {describe(entry)}
                      {entry.ms != null && <span className="text-[#766E84]"> · {entry.ms} ms</span>}
                    </span>
                  </li>
                ))}
              </ol>
            ) : <p className="text-xs text-[#766E84]">{t('No connection attempts yet.')}</p>}
            {connectionLog.length > 0 && (
              <button type="button" onClick={copyLog} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#401457] hover:underline cursor-pointer">
                {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                {copied ? t('Copied') : t('Copy log for support')}
              </button>
            )}
            <p className="mt-2 text-[11px] text-[#8E869C]">{t('This log is kept only in this browser tab.')}</p>
          </div>
        </details>
      </section>
    </main>
  );
}
