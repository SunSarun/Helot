const API_BASE = import.meta.env.VITE_API_BASE || '/api';

export async function backendIsAvailable(signal) {
  try {
    const response = await fetch(`${API_BASE}/health`, {
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    });
    if (!response.ok) return false;
    const health = await response.json();
    return health?.service === 'shalom-crm' && health.status === 'ok';
  } catch {
    return false;
  }
}

export async function requestWorkspace(path, method = 'GET', data, { signal } = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    signal,
    credentials: 'same-origin',
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(data ?? {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error || 'The workspace is unavailable. Try again shortly.');
    error.status = response.status;
    throw error;
  }
  return result;
}
