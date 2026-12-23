import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ACCESS_ROLES } from '../data/accessRoles';
import { downloadFile, filePayload, inlineFilePayload } from '../lib/crmFiles';
import { startUpload } from '../lib/uploadProgress';
import { lockChanges, requestWorkspace as request } from '../lib/workspaceApi';
import { clearWorkspaceCache } from '../lib/useWorkspaceData';
import { isTelegramApp } from '../lib/telegramWebApp';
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
  unbilledServices: [],
  users: [],
  portalAccounts: [],
  rolePermissions: {},
  activities: [],
  reservations: [],
  serviceRequests: [],
  telegramUnread: [],
  profileRequests: [],
  staffPhotos: {},
  company: null,
  profileRequest: null,
};

export function CrmProvider({ children }) {
  const [workspace, setWorkspace] = useState(emptyWorkspace);
  const [connection, setConnection] = useState('loading');
  const backend = useBackendStatus();
  const { backendStatus, checkBackend, logConnection, checkCount } = backend;
  const [toasts, setToasts] = useState([]);
  const [modalState, setModalState] = useState({ type: null, payload: null });
  const [saving, setSaving] = useState(false);
  const mutation = useRef(false);
  const revision = useRef(0);
  const timers = useRef(new Map());
  const previousBackendStatus = useRef('checking');

  // A dismissed toast is marked leaving, slides out (.toast-leave in index.css), then goes.
  const dismissToast = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    setToasts((previous) => previous.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)));
    timers.current.set(id, setTimeout(() => {
      timers.current.delete(id);
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
    }, 180));
  }, []);

  const notify = useCallback((message, tone = 'success') => {
    const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    setToasts((previous) => [...previous, { id, message, tone }]);
    timers.current.set(id, setTimeout(() => dismissToast(id), tone === 'error' ? 6500 : 4200));
  }, [dismissToast]);

  const closeModal = useCallback(() => setModalState({ type: null, payload: null }), []);
  const openModal = useCallback((type, payload = null) => setModalState({ type, payload }), []);

  const clearSession = useCallback(() => {
    clearWorkspaceCache();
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
        // The server answered health checks but could not load the workspace.
        logConnection({
          source: 'workspace', ok: false, status: error.status || 0,
          reason: error.name === 'TimeoutError' ? 'timeout' : error.status ? 'http' : 'network',
        });
        setConnection('unavailable');
      }
    }
  }, [clearSession, logConnection]);

  useEffect(() => {
    const recovered = previousBackendStatus.current === 'offline' && backendStatus === 'online';
    previousBackendStatus.current = backendStatus;
    if (recovered) refresh();
  }, [backendStatus, refresh]);

  // Signed in but cut off from the server: the workspace stays on screen, so nothing typed is
  // lost, but every change is refused (see lockChanges) until the connection is back.
  // Before anyone signs in, App shows the 503 page instead.
  const changesLocked = Boolean(workspace.user) && (backendStatus === 'offline' || connection === 'unavailable');
  const wasLocked = useRef(false);
  useLayoutEffect(() => {
    lockChanges(changesLocked);
    if (wasLocked.current && !changesLocked && workspace.user) notify('Connection restored. You can make changes again.');
    wasLocked.current = changesLocked;
  }, [changesLocked, workspace.user, notify]);

  // While the workspace failed to load, try again after each health check that passes.
  const connectionRef = useRef(connection);
  useEffect(() => { connectionRef.current = connection; }, [connection]);
  useEffect(() => {
    if (checkCount && connectionRef.current === 'unavailable' && backendStatus === 'online') refresh();
  }, [checkCount, backendStatus, refresh]);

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

  // Signs in and resolves to { user, recoveryCodes }; `recoveryCodes` only when an authenticator app was just set up.
  // { twoStep } means nobody is signed in yet: the account needs that second step first (SecondStep).
  const authenticate = async (path, data) => {
    revision.current += 1;
    let result;
    try {
      result = await request(path, 'POST', data);
    } catch (error) {
      if (error.answer?.twoStep) return { twoStep: error.answer.twoStep };
      throw error;
    }
    revision.current += 1;
    if (!result.user) return result;
    const { recoveryCodes, ...signedIn } = result;
    clearWorkspaceCache();
    setWorkspace(signedIn);
    setConnection('ready');
    return { user: signedIn.user, recoveryCodes };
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
      if (error instanceof TypeError) {
        setConnection('unavailable');
        checkBackend();
      }
      notify(error instanceof TypeError ? 'The workspace is unavailable. Try again shortly.' : error.message, 'error');
      return null;
    } finally {
      mutation.current = false;
      setSaving(false);
    }
  };

  // A change that may carry a picked file: the file streams first (POST /api/uploads), then the request names
  // its upload ID. `target` is the record or form the file is for, where its progress shows
  // (lib/uploadProgress.js); the bar stays up until the change is saved, not just until the bytes are sent.
  const changeWithFile = async (target, file, path, method, fields, message) => {
    let progress = null;
    try {
      return await change(path, method, async () => {
        if (!file) return fields;
        progress = startUpload(target, [file]);
        return { ...fields, ...await filePayload(file, progress.step(file)) };
      }, message);
    } finally {
      progress?.end();
    }
  };

  const add = (module, data, message) => change(`/${module}`, 'POST', () => data, message);
  const update = (module, id, data, message) => change(`/${module}/${id}`, 'PATCH', () => data, message);
  // Company logos and pictures are resized on the server; this only keeps uploads reasonable.
  const logoPayload = async (file) => {
    if (file && file.size > 5 * 1024 * 1024) throw new Error('Choose a logo up to 5 MB.');
    return { logo: file ? (await inlineFilePayload(file)).fileData : '' };
  };
  const savePhoto = (path, file) => change(path, 'PATCH', async () => {
    if (file && file.size > 5 * 1024 * 1024) throw new Error('Choose a profile picture up to 5 MB.');
    return { profilePhoto: file ? (await inlineFilePayload(file)).fileData : '' };
  }, file ? 'Profile picture saved.' : 'Profile picture removed.');
  const activeUser = workspace.user;
  const role = ACCESS_ROLES.find((item) => item.name === activeUser?.role);
  const activeRole = role && { ...role, permissions: activeUser.permissions ?? {} };

  return (
    <CrmContext.Provider value={{
      ...workspace,
      // Drafts made from completed tasks wait for Finance and stay out of every total.
      invoices: workspace.invoices.filter((item) => item.status !== 'Draft'),
      draftInvoices: workspace.invoices.filter((item) => item.status === 'Draft'),
      // Completed services not billed yet (billing roles only; the portal never receives them).
      unbilledServices: workspace.unbilledServices || [],
      activeUser,
      activeRole,
      staffUsers: workspace.users.filter((user) => user.role !== 'User'),
      // Portal accounts of the clients this person can see (staff only; the portal never receives them).
      portalAccounts: workspace.portalAccounts || [],
      // Company detail changes waiting for review (staff who edit client profiles only).
      profileRequests: workspace.profileRequests || [],
      // Pictures by account name for task assignees, service agents and activity entries:
      // staff from staffPhotos, plus the portal accounts this person can see.
      photoByName: {
        ...Object.fromEntries((workspace.portalAccounts || []).filter((item) => item.photo).map((item) => [item.name, item.photo])),
        ...(workspace.staffPhotos || {}),
      },
      connection,
      changesLocked,
      ...backend,
      refresh,
      saving,
      toasts,
      notify,
      dismissToast,
      modalState,
      openModal,
      closeModal,
      updateOwnSettings: (changes, message) => change('/me/settings', 'PATCH', () => changes, message),
      updateOwnPhoto: (file) => savePhoto('/me/settings', file),
      updateUserPhoto: (id, file) => savePhoto(`/users/${encodeURIComponent(id)}`, file),
      addClient: (form) => add('clients', form, 'Client registered.'),
      updateClient: (id, form) => update('clients', id, form, 'Client profile updated.'),
      addEngagement: (form) => add('engagements', form, 'Service assigned.'),
      addServiceType: (form) => add('services', form, 'Service type added.'),
      updateServiceType: (id, form) => update('services', id, form, 'Service type updated.'),
      updateEngagement: (id, form) => update('engagements', id, form, 'Service updated.'),
      updateEngagementProgress: (id, form) => update('engagements', `${id}/progress`, form, 'Service progress saved.'),
      // Pass message null to save quietly, when an update to the client follows.
      updateReservation: (id, form, message = 'Consultation saved.') => update('reservations', id, form, message),
      requestService: (form) => add('portal/service-requests', form, 'Request sent. Our team will reply soon.'),
      cancelServiceRequest: (id) => add(`portal/service-requests/${encodeURIComponent(id)}/cancel`, {}, 'Request cancelled.'),
      updateClientLogo: (id, file) => change(`/clients/${encodeURIComponent(id)}/logo`, 'POST', () => logoPayload(file),
        file ? 'Company logo saved.' : 'Company logo removed.'),
      updateCompanyLogo: (file) => change('/portal/company/logo', 'POST', () => logoPayload(file),
        file ? 'Company logo saved.' : 'Company logo removed.'),
      switchPrimaryContact: (path, person) => change(path, 'POST', () => person, 'Primary contact changed.'),
      // Portal: the company admin hands the role to an active colleague, who becomes the primary contact.
      makeCompanyAdmin: (userId) => change('/portal/company/primary-contact', 'POST', () => ({ userId }),
        'The admin role was handed over. You are now a user.'),
      updateCompanyProfile: (changes, message) => change('/portal/company', 'PATCH', () => changes, message),
      cancelProfileRequest: () => add('portal/company/cancel-request', {}, 'Change request withdrawn.'),
      approveProfileRequest: (id) => add(`profile-requests/${encodeURIComponent(id)}/approve`, {}, 'Company details updated.'),
      declineProfileRequest: (id, response) => add(`profile-requests/${encodeURIComponent(id)}/decline`, { response }, 'Request declined.'),
      // Deleting only marks the record deleted on the server; the new snapshot no longer lists it.
      deleteRecord: (module, id, message) => add(`${module}/${encodeURIComponent(id)}/delete`, {}, message),
      deleteServiceRequest: (id) => add(`portal/service-requests/${encodeURIComponent(id)}/delete`, {}, 'Request deleted.'),
      declineServiceRequest: (id, response) => add(`service-requests/${encodeURIComponent(id)}/decline`, { response }, 'Request declined.'),
      // The Add a document window shows its upload at 'document-form'; a document's own file, at its ID.
      addDocument: ({ file, ...form }) => changeWithFile('document-form', file, '/documents', 'POST', form, 'Document saved.'),
      updateDocument: (id, { file, ...form }) => changeWithFile(id, file, `/documents/${id}`, 'PATCH', form, 'Document updated.'),
      uploadPortalDocument: (id, file) => changeWithFile(id, file, `/portal/documents/${encodeURIComponent(id)}`, 'POST', {},
        'Document uploaded. Our team will review it shortly.'),
      downloadDocument: (id) => downloadFile(`/documents/${encodeURIComponent(id)}/attachment`),
      addTask: (form) => add('tasks', form, 'Task assigned.'),
      updateTask: (id, form) => update('tasks', id, form, 'Task updated.'),
      moveTask: (id, status) => update('tasks', id, { status }, status === 'Completed' ? 'Task completed.' : 'Task updated.'),
      sendTaskReminder: (id) => add(`tasks/${id}/remind`, {}, 'Reminder added to the assignee’s workspace.'),
      addCommunication: (form) => add('communications', form, 'Note saved.'),
      setFollowUpReminder: (id, reminderEnabled) => update('communications', id, { reminderEnabled }, reminderEnabled ? 'Follow-up reminder enabled.' : 'Follow-up reminder turned off.'),
      completeFollowUp: (id) => update('communications', id, { statusType: 'completed' }, 'Follow-up completed.'),
      addInvoice: (form) => add('invoices', form, 'Invoice issued.'),
      issueInvoice: (id, form) => add(`invoices/${encodeURIComponent(id)}/issue`, form, 'Invoice issued.'),
      discardDraftInvoice: (id) => add(`invoices/${encodeURIComponent(id)}/delete`, {}, 'Draft invoice discarded.'),
      recordPayment: (id, payment) => add(`invoices/${encodeURIComponent(id)}/payments`, payment,
        payment.paymentType === 'Full' ? 'Full payment recorded. The invoice is paid.' : 'Partial payment recorded.'),
      // One payment across a company's open invoices; the server pays the oldest due first.
      recordClientPayment: (clientId, payment) => add(`clients/${encodeURIComponent(clientId)}/payments`, payment,
        payment.paymentType === 'Full' ? 'Payment recorded. The invoices you chose are paid.' : 'Partial payment recorded. It went to the oldest invoices first.'),
      inviteUser: async (form) => {
        const result = await add('users', form, 'Invitation created.');
        if (result) await refresh();
        return result;
      },
      renewInvitation: (id) => add(`users/${id}/invitation`, {}, 'New invitation link created.'),
      updateUser: (id, form) => update('users', id, form, 'Account saved.'),
      resetTwoStep: (id) => add(`users/${encodeURIComponent(id)}/two-step/reset`, {}, 'Two-step sign-in reset.'),
      loginWithCredentials: (email, password) => authenticate('/auth/login', { email, password }),
      acceptInvitation: (token, password) => authenticate('/auth/accept', { token, password }),
      finishSignIn: (challenge, code) => authenticate('/auth/two-step', { challenge, code }),
      // Telegram Mini App: a linked Telegram account opens a session without a password, and one that is not
      // linked yet gets { linked: false, firstName }.
      telegramSignIn: (initData) => authenticate('/telegram/app/session', { initData }),
      telegramLink: (initData, email, password) => authenticate('/telegram/app/link', { initData, email, password }),
      // In the Telegram app, signing out also unlinks Telegram, so the next person on this phone needs the password.
      signOut: async () => {
        if (await change(isTelegramApp() ? '/telegram/app/unlink' : '/auth/logout', 'POST')) clearSession();
      },
      // telegramLink, when set, lets the person get updates on Telegram by pressing Start.
      submitReservation: async (form) => {
        const result = await request('/reservations', 'POST', form);
        return { ...result.reservation, telegramLink: result.telegramLink || '' };
      },
    }}>
      {children}
    </CrmContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChangesLocked() {
  return useContext(CrmContext)?.changesLocked ?? false;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCrm() {
  const context = useContext(CrmContext);
  if (!context) throw new Error('CRM screens require a CRM provider.');
  return context;
}
