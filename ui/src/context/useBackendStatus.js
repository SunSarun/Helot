import { useCallback, useEffect, useRef, useState } from 'react';
import { backendIsAvailable } from '../lib/workspaceApi';

export function useBackendStatus() {
  const [backendStatus, setBackendStatus] = useState('checking');
  const pending = useRef(null);

  const checkBackend = useCallback(async () => {
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    const available = await backendIsAvailable(request.signal);
    if (!request.signal.aborted) setBackendStatus(available ? 'online' : 'offline');
  }, []);

  useEffect(() => {
    const initialCheck = setTimeout(checkBackend, 0);
    const timer = setInterval(() => {
      if (!document.hidden) checkBackend();
    }, 5000);
    window.addEventListener('focus', checkBackend);
    window.addEventListener('online', checkBackend);
    window.addEventListener('offline', checkBackend);
    return () => {
      pending.current?.abort();
      clearTimeout(initialCheck);
      clearInterval(timer);
      window.removeEventListener('focus', checkBackend);
      window.removeEventListener('online', checkBackend);
      window.removeEventListener('offline', checkBackend);
    };
  }, [checkBackend]);

  return { backendStatus, checkBackend };
}
