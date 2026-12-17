import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ACCESS_ROLES } from '../data/accessRoles';

const API_BASE = import.meta.env.VITE_API_BASE || '/api';
const CrmContext = createContext(null);
const emptyWorkspace = {
  user: null,
  clients: [],
  engagements: [],
  documents: [],
  tasks: [],
  communications: [],
  invoices: [],
  users: [],
  activities: [],
};

async function request(path, method = 'GET', data) {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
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

async function filePayload(file) {
  if (!file) return {};
  if (!file.size || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a file between 1 byte and 10 MB.');
  }
  const fileData = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
  return { fileName: file.name, fileData };
}

export function CrmProvider({ children }) {
  const [workspace, setWorkspace] = useState(emptyWorkspace);
  const [connection, setConnection] = useState('loading');
  const [toasts, setToasts] = useState([]);
  const [modalState, setModalState] = useState({ type: null, payload: null });
  const [saving, setSaving] = useState(false);
  const mutation = useRef(false);
  const revision = useRef(0);
  const timers = useRef(new Map());

  const dismissToast = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback((message, tone = 'success') => {
    const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    setToasts((previous) => [...previous, { id, message, tone }]);
    timers.current.set(id, setTimeout(() => dismissToast(id), tone === 'error' ? 6500 : 4200));
  }, [dismissToast]);

  const closeModal = useCallback(() => setModalState({ type: null, payload: null }), []);
  const openModal = useCallback((type, payload = null) => setModalState({ type, payload }), []);

  const clearSession = useCallback(() => {
    setWorkspace(emptyWorkspace);
    closeModal();
  }, [closeModal]);

  const refresh = useCallback(async () => {
    if (mutation.current) return;
    const version = ++revision.current;
    try {
      const data = await request('/bootstrap');
      if (revision.current !== version) return;
      setWorkspace(data);
      setConnection('ready');
    } catch (error) {
      if (revision.current !== version) return;
      if (error.status === 401) {
        clearSession();
        setConnection('ready');
      } else {
        setConnection('unavailable');
      }
    }
  }, [clearSession]);

  useEffect(() => {
    const id = setTimeout(refresh, 0);
    return () => {
      clearTimeout(id);
      revision.current += 1;
    };
  }, [refresh]);

  const sessionUserId = workspace.user?.id;
  useEffect(() => {
    if (!sessionUserId) return;
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 30_000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh, sessionUserId]);

  const authenticate = async (path, data) => {
    revision.current += 1;
    const result = await request(path, 'POST', data);
    revision.current += 1;
    setWorkspace(result);
    setConnection('ready');
    return result.user;
  };

  const change = async (path, method, data, message) => {
    if (mutation.current) return null;
    revision.current += 1;
    mutation.current = true;
    setSaving(true);
    try {
      const result = await request(path, method, await data?.());
      if (result.user && Array.isArray(result.clients)) setWorkspace(result);
      setConnection('ready');
      if (message) notify(message);
      return result;
    } catch (error) {
      if (error.status === 401) clearSession();
      if (error instanceof TypeError) setConnection('unavailable');
      notify(error instanceof TypeError ? 'The workspace is unavailable. Try again shortly.' : error.message, 'error');
      return null;
    } finally {
      mutation.current = false;
      setSaving(false);
    }
  };

  const add = (module, data, message) => change(`/${module}`, 'POST', () => data, message);
  const update = (module, id, data, message) => change(`/${module}/${id}`, 'PATCH', () => data, message);
  const activeUser = workspace.user;
  const activeRole = ACCESS_ROLES.find((role) => role.name === activeUser?.role);

  return (
    <CrmContext.Provider value={{
      ...workspace,
      activeUser,
      activeRole,
      connection,
      refresh,
      saving,
      toasts,
      notify,
      dismissToast,
      modalState,
      openModal,
      closeModal,
      addClient: (form) => add('clients', form, 'Client registered.'),
      updateClient: (id, form) => update('clients', id, form, 'Client profile updated.'),
      addEngagement: (form) => add('engagements', form, 'Service assigned.'),
      updateEngagement: (id, form) => update('engagements', id, form, 'Service updated.'),
      addDocument: ({ file, ...form }) => change('/documents', 'POST', async () => ({
        ...form, ...await filePayload(file),
      }), 'Document saved.'),
      updateDocument: (id, { file, ...form }) => change(`/documents/${id}`, 'PATCH', async () => ({
        ...form, ...await filePayload(file),
      }), 'Document updated.'),
      downloadDocument: async (id) => {
        try {
          const { fileData, fileName } = await request(`/documents/${id}/attachment`);
          const bytes = Uint8Array.from(atob(fileData), (character) => character.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = fileName;
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
          notify(error.message, 'error');
        }
      },
      addTask: (form) => add('tasks', form, 'Task assigned.'),
      updateTask: (id, form) => update('tasks', id, form, 'Task updated.'),
      sendTaskReminder: (id) => add(`tasks/${id}/remind`, {}, 'Reminder added to the assignee’s workspace.'),
      addCommunication: (form) => add('communications', form, 'Interaction logged.'),
      setFollowUpReminder: (id, reminderEnabled) => update('communications', id, { reminderEnabled }, reminderEnabled ? 'Follow-up reminder enabled.' : 'Follow-up reminder turned off.'),
      completeFollowUp: (id) => update('communications', id, { statusType: 'completed' }, 'Follow-up completed.'),
      addInvoice: (form) => add('invoices', form, 'Invoice created.'),
      recordPayment: (id, amount, method, date) => add(`invoices/${id}/payments`, { amount, method, date }, 'Payment recorded.'),
      inviteUser: async (form) => {
        const result = await add('users', form, 'Invitation created.');
        if (result) await refresh();
        return result;
      },
      renewInvitation: (id) => add(`users/${id}/invitation`, {}, 'New invitation link created.'),
      updateUser: (id, form) => update('users', id, form, 'Member access updated.'),
      loginWithCredentials: (email, password) => authenticate('/auth/login', { email, password }),
      acceptInvitation: (token, password) => authenticate('/auth/accept', { token, password }),
      signOut: async () => {
        if (await change('/auth/logout', 'POST')) clearSession();
      },
      submitReservation: async (form) => (await request('/reservations', 'POST', form)).reservation,
    }}>
      {children}
    </CrmContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCrm() {
  const context = useContext(CrmContext);
  if (!context) throw new Error('CRM screens require a CRM provider.');
  return context;
}
