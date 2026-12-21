import { useCallback, useEffect, useRef, useState } from 'react';
import { checkHealth } from '../lib/workspaceApi';

const RETRY_MS = 5000;
const LOG_LIMIT = 50;

// Watches /api/health every five seconds and keeps a short connection log in the browser.
// Failed checks are always logged; successful ones only when the connection comes back,
// so the log does not fill up while everything works.
export function useBackendStatus() {
  const [backendStatus, setBackendStatus] = useState('checking');
  const [checking, setChecking] = useState(false);
  const [nextCheckAt, setNextCheckAt] = useState(0);
  const [connectionLog, setConnectionLog] = useState([]);
  const [checkCount, setCheckCount] = useState(0);
  const pending = useRef(null);
  const timer = useRef(null);
  const status = useRef('checking');
  const checkAgain = useRef(null);

  const logConnection = useCallback((entry) => {
    setConnectionLog((list) => [{ id: `${Date.now()}-${list.length}`, at: new Date().toISOString(), ...entry }, ...list].slice(0, LOG_LIMIT));
  }, []);

  const checkBackend = useCallback(async () => {
    pending.current?.abort();
    clearTimeout(timer.current);
    const request = new AbortController();
    pending.current = request;
    setChecking(true);
    const started = performance.now();
    const result = await checkHealth(request.signal);
    if (request.signal.aborted) return;
    const next = result.ok ? 'online' : 'offline';
    if (!result.ok || status.current !== 'online') {
      logConnection({ source: 'health', ok: result.ok, reason: result.reason, status: result.status, ms: Math.round(performance.now() - started) });
    }
    status.current = next;
    setBackendStatus(next);
    setChecking(false);
    setCheckCount((count) => count + 1);
    // The next check is scheduled after this one ends, so the page can count down to it.
    const schedule = () => {
      setNextCheckAt(Date.now() + RETRY_MS);
      timer.current = setTimeout(() => {
        if (document.hidden) schedule();
        else checkAgain.current?.();
      }, RETRY_MS);
    };
    schedule();
  }, [logConnection]);
  useEffect(() => { checkAgain.current = checkBackend; }, [checkBackend]);

  useEffect(() => {
    const initialCheck = setTimeout(checkBackend, 0);
    const visible = () => { if (!document.hidden) checkBackend(); };
    window.addEventListener('focus', checkBackend);
    window.addEventListener('online', checkBackend);
    window.addEventListener('offline', checkBackend);
    document.addEventListener('visibilitychange', visible);
    return () => {
      pending.current?.abort();
      clearTimeout(initialCheck);
      clearTimeout(timer.current);
      window.removeEventListener('focus', checkBackend);
      window.removeEventListener('online', checkBackend);
      window.removeEventListener('offline', checkBackend);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [checkBackend]);

  return { backendStatus, checkBackend, checking, nextCheckAt, connectionLog, logConnection, checkCount };
}
