import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ACCESS_ROLES } from '../data/accessRoles';
import { downloadFile, filePayload } from '../lib/crmFiles';
import { requestWorkspace as request } from '../lib/workspaceApi';
import { useBackendStatus } from './useBackendStatus';

const CrmContext = createContext(null);
const emptyWorkspace = {
  user: null,
  clients: [],
  services: [],
  engagements: [],
  documents: [],
  tasks: [],
  communications: [],
  invoices: [],
  users: [],
  rolePermissions: {},
  activities: [],
  reservations: [],
};

export function CrmProvider({ children }) {
  const [workspace, setWorkspace] = useState(emptyWorkspace);
  const [connection, setConnection] = useState('loading');
  const { backendStatus, checkBackend } = useBackendStatus();
  const [toasts, setToasts] = useState([]);
  const [modalState, setModalState] = useState({ type: null, payload: null });
  const [saving, setSaving] = useState(false);
  const mutation = useRef(false);
  const revision = useRef(0);
  const timers = useRef(new Map());
  const previousBackendStatus = useRef('checking');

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
      const data = await request('/bootstrap', 'GET', undefined, { signal: AbortSignal.timeout(8000) });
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
    const recovered = previousBackendStatus.current === 'offline' && backendStatus === 'online';
    previousBackendStatus.current = backendStatus;
    if (recovered) refresh();
  }, [backendStatus, refresh]);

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
  const role = ACCESS_ROLES.find((item) => item.name === activeUser?.role);
  const activeRole = role && { ...role, permissions: activeUser.permissions ?? {} };

  return (
    <CrmContext.Provider value={{
      ...workspace,
      activeUser,
      activeRole,
      staffUsers: workspace.users.filter((user) => user.role !== 'User'),
      connection,
      backendStatus,
      checkBackend,
      refresh,
      saving,
      toasts,
      notify,
      dismissToast,
      modalState,
      openModal,
      closeModal,
      updateOwnSettings: (changes, message) => change('/me/settings', 'PATCH', () => changes, message),
      updateOwnPhoto: (file) => change('/me/settings', 'PATCH', async () => {
        if (file && file.size > 5 * 1024 * 1024) throw new Error('Choose a profile picture up to 5 MB.');
        return { profilePhoto: file ? (await filePayload(file)).fileData : '' };
      }, file ? 'Profile picture saved.' : 'Profile picture removed.'),
      addClient: (form) => add('clients', form, 'Client registered.'),
      updateClient: (id, form) => update('clients', id, form, 'Client profile updated.'),
      addEngagement: (form) => add('engagements', form, 'Service assigned.'),
      addServiceType: (form) => add('services', form, 'Service type added.'),
      updateServiceType: (id, form) => update('services', id, form, 'Service type updated.'),
      updateEngagement: (id, form) => update('engagements', id, form, 'Service updated.'),
      updateEngagementProgress: (id, form) => update('engagements', `${id}/progress`, form, 'Service progress saved.'),
      updateReservation: (id, form) => update('reservations', id, form, 'Reservation updated.'),
      addDocument: ({ file, ...form }) => change('/documents', 'POST', async () => ({
        ...form, ...await filePayload(file),
      }), 'Document saved.'),
      updateDocument: (id, { file, ...form }) => change(`/documents/${id}`, 'PATCH', async () => ({
        ...form, ...await filePayload(file),
      }), 'Document updated.'),
      downloadDocument: async (id) => {
        try {
          downloadFile(await request(`/documents/${id}/attachment`));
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
