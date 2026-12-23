const API_BASE = import.meta.env.VITE_API_BASE || '/api';

// While a signed-in session has lost the server, every request that would change data is refused
// here, before it is sent: the workspace stays on screen read-only until the connection is back.
export const CHANGES_LOCKED_MESSAGE = 'Connection lost. Changes are locked until it’s back.';
let changesLocked = false;
export function lockChanges(locked) {
  changesLocked = locked;
}
export function assertChangesAllowed() {
  if (!changesLocked) return;
  const error = new Error(CHANGES_LOCKED_MESSAGE);
  error.locked = true;
  throw error;
}

// Checks /api/health and says why it failed, for the connection log on the 503 page.
// reason: ok | offline | network | timeout | proxy | gateway-timeout | database | not-crm | http
export async function checkHealth(signal) {
  try {
    const response = await fetch(`${API_BASE}/health`, {
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    });
    const health = await response.json().catch(() => null);
    const crm = health?.service === 'helot-crm';
    if (response.ok && crm && health.status === 'ok') return { ok: true, reason: 'ok', status: response.status };
    if (crm && health.status === 'unavailable') return { ok: false, reason: 'database', status: response.status };
    if (response.status === 502) return { ok: false, reason: 'proxy', status: 502 };
    if (response.status === 504) return { ok: false, reason: 'gateway-timeout', status: 504 };
    return { ok: false, reason: response.ok ? 'not-crm' : 'http', status: response.status };
  } catch (error) {
    if (signal.aborted) return { ok: false, reason: 'aborted', status: 0 };
    if (!navigator.onLine) return { ok: false, reason: 'offline', status: 0 };
    return { ok: false, reason: error.name === 'TimeoutError' ? 'timeout' : 'network', status: 0 };
  }
}

export async function requestWorkspace(path, method = 'GET', data, { signal, keepalive = false } = {}) {
  if (method !== 'GET') assertChangesAllowed();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    signal,
    keepalive,
    credentials: 'same-origin',
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(data ?? {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error || 'The workspace is unavailable. Try again shortly.');
    error.status = response.status;
    error.answer = result; // Some refusals say more than a message, such as the code a sign-in still needs.
    throw error;
  }
  return result;
}

// A POST whose answer is a file, such as an exported PDF: the file, or an error carrying the
// server's message and status, as requestWorkspace throws.
export async function requestFile(path, data, { signal } = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    signal,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data ?? {}),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const error = new Error(result?.error || 'The workspace is unavailable. Try again shortly.');
    error.status = response.status;
    throw error;
  }
  return response.blob();
}
