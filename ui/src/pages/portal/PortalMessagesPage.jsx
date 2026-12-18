import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, Download, MessageSquare, Paperclip, Send, X } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { PageHeader, PrimaryButton, SecondaryButton } from '../../components/ui/Primitives';
import { useCrm } from '../../context/CrmContext';
import { downloadFile, filePayload } from '../../lib/crmFiles';
import { requestWorkspace } from '../../lib/workspaceApi';
import { useLanguage } from '../../locales/language';

const CHAT_PATH = '/chat';
const POLL_INTERVAL = 8000;

function mergeMessages(previous, recent) {
  const messages = new Map();
  for (const message of [...previous, ...recent]) messages.set(message.id, message);
  return [...messages.values()].sort((first, second) => first.createdAt.localeCompare(second.createdAt));
}

function useChatResource(path, conversation = false) {
  const { refresh } = useCrm();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const controller = useRef(null);
  const version = useRef(0);

  const reload = useCallback(async () => {
    const signal = controller.current?.signal;
    const revision = ++version.current;
    try {
      const result = await requestWorkspace(path, 'GET', undefined, { signal });
      if (signal?.aborted || version.current !== revision) return;
      setData((previous) => {
        if (!conversation || !previous) return result;
        const loadedIds = new Set(previous.messages.map(({ id }) => id));
        if (!result.messages.some(({ id }) => loadedIds.has(id))) return result;
        return { ...result, messages: mergeMessages(previous.messages, result.messages), nextBefore: previous.nextBefore };
      });
      setError('');
    } catch (failure) {
      if (signal?.aborted || version.current !== revision) return;
      if (failure.status === 401) refresh();
      setError(failure.message);
    }
  }, [conversation, path, refresh]);

  useEffect(() => {
    const requestController = new AbortController();
    controller.current = requestController;
    reload();
    const timer = setInterval(() => { if (!document.hidden) reload(); }, POLL_INTERVAL);
    window.addEventListener('focus', reload);
    return () => {
      requestController.abort();
      clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [reload]);

  return { data, error, reload, setData };
}

function MessageTime({ value }) {
  const { language } = useLanguage();
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return null;
  const formatter = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh',
  });
  return <time dateTime={value}>{formatter.format(date)}</time>;
}

function ChatError({ error, onRetry }) {
  const { t } = useLanguage();
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FCE9ED] px-3 py-2 text-sm text-[#A42843]">
      {t(error)}
      {onRetry && <button type="button" className="font-semibold underline" onClick={onRetry}>{t('Retry')}</button>}
    </div>
  );
}

function Conversation({ selected, staff, onThreadChanged }) {
  const { t } = useLanguage();
  const { refresh } = useCrm();
  const path = `${CHAT_PATH}/${encodeURIComponent(selected.id)}`;
  const conversation = useChatResource(path, true);
  const thread = conversation.data?.thread || selected;
  const messages = conversation.data?.messages || [];
  const lastId = messages.at(-1)?.id;
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [paging, setPaging] = useState(false);
  const [actionError, setActionError] = useState('');
  const fileInput = useRef(null);
  const sending = useRef(false);
  const draftId = useRef(null);
  const scroller = useRef(null);
  const stayAtBottom = useRef(true);

  useEffect(() => {
    if (lastId && stayAtBottom.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [lastId]);

  function messageFailure(error) {
    if (error.status === 401) refresh();
    setActionError(error.message);
  }

  async function send(event) {
    event.preventDefault();
    if (sending.current || (!body.trim() && !file) || thread.archivedAt) return;
    sending.current = true;
    setSubmitting(true);
    setActionError('');
    try {
      draftId.current ||= crypto.randomUUID?.();
      const { message } = await requestWorkspace(`${path}/messages`, 'POST', {
        body: body.trim(), requestId: draftId.current, ...await filePayload(file),
      });
      stayAtBottom.current = true;
      conversation.setData((previous) => ({ ...previous, thread, messages: mergeMessages(previous?.messages || [], [message]) }));
      if (fileInput.current) fileInput.current.value = '';
      draftId.current = null;
      setBody('');
      setFile(null);
      conversation.reload();
    } catch (error) {
      messageFailure(error);
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  }

  async function loadEarlier() {
    if (paging || conversation.data?.nextBefore == null) return;
    setPaging(true);
    setActionError('');
    try {
      const { messages: earlier, nextBefore } = await requestWorkspace(`${path}?before=${encodeURIComponent(conversation.data.nextBefore)}`);
      conversation.setData((previous) => ({ ...previous, messages: mergeMessages(earlier, previous.messages), nextBefore }));
    } catch (error) {
      messageFailure(error);
    } finally {
      setPaging(false);
    }
  }

  async function toggleArchive() {
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    setActionError('');
    try {
      const result = await requestWorkspace(path, 'PATCH', { archived: !thread.archivedAt });
      onThreadChanged(thread.id, Boolean(result.thread?.archivedAt ?? !thread.archivedAt));
    } catch (error) {
      messageFailure(error);
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  }

  async function download(messageId) {
    setActionError('');
    try {
      downloadFile(await requestWorkspace(`${path}/messages/${encodeURIComponent(messageId)}/attachment`));
    } catch (error) {
      messageFailure(error);
    }
  }

  return (
    <section className="flex min-h-105 min-w-0 flex-col rounded-2xl border border-[#ECE9F1] bg-white" aria-label={t('Conversation')}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE9F1] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="break-words text-base font-bold">{staff ? thread.clientName : t('Shalom Solution team')}</h2>
          {thread.archivedAt && <p className="mt-0.5 text-xs text-[#665D74]">{t('Archived conversation')}</p>}
        </div>
        {staff && (
          <button type="button" disabled={submitting || !conversation.data} className="inline-flex items-center gap-2 rounded-lg border border-[#E7E0ED] px-3 py-2 text-xs font-semibold text-plum-900 hover:bg-[#F8F5FB] disabled:opacity-50" onClick={toggleArchive}>
            {thread.archivedAt ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
            {thread.archivedAt ? t('Restore conversation') : t('Archive conversation')}
          </button>
        )}
      </header>
      {conversation.error && <div className="px-4 pt-3"><ChatError error={conversation.error} onRetry={conversation.reload} /></div>}
      <div ref={scroller} onScroll={(event) => {
        const element = event.currentTarget;
        stayAtBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 96;
      }} className="max-h-[min(52vh,39rem)] min-h-36 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5" role="log" aria-label={t('Messages')}>
        {!conversation.data && !conversation.error && <p className="text-sm text-[#665D74]">{t('Loading messages…')}</p>}
        {conversation.data && !messages.length && <p className="text-sm text-[#665D74]">{t('Send a message or attach a file to begin the conversation.')}</p>}
        {conversation.data?.nextBefore != null && (
          <div className="text-center"><PrimaryButton disabled={paging} onClick={loadEarlier} className="text-xs!">{t(paging ? 'Loading messages…' : 'Load earlier messages')}</PrimaryButton></div>
        )}
        {messages.map((message) => {
          const own = message.senderType === (staff ? 'staff' : 'customer');
          return (
            <article key={message.id} className={`w-fit max-w-[92%] rounded-xl px-3 py-2 sm:max-w-[82%] ${own ? 'ml-auto bg-[#F3ECF8]' : 'bg-[#F5F4F8]'}`}>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#665D74]">
                <span className="font-semibold text-[#372A43]">{message.senderName}</span><MessageTime value={message.createdAt} />
              </p>
              {message.body && <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed">{message.body}</p>}
              {message.fileName && (
                <button type="button" className="auth-link mt-1.5 max-w-full text-xs font-semibold" onClick={() => download(message.id)}>
                  <Download size={14} className="shrink-0" aria-hidden="true" /><span className="[overflow-wrap:anywhere] text-left">{message.fileName}</span>
                </button>
              )}
            </article>
          );
        })}
      </div>
      {actionError && <div className="px-4 pb-3"><ChatError error={actionError} /></div>}
      {!thread.archivedAt && conversation.data && (
        <form onSubmit={send} className="grid gap-2 border-t border-[#ECE9F1] px-4 py-3 sm:px-5">
          <label className="auth-field">
            {t('Message')}
            <textarea value={body} onChange={(event) => { draftId.current = null; setBody(event.target.value); }} rows={3} maxLength={5000} placeholder={t('Write a message…')} disabled={submitting} />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input ref={fileInput} type="file" className="hidden" onChange={(event) => { draftId.current = null; setFile(event.target.files[0] || null); }} />
            <SecondaryButton onClick={() => fileInput.current?.click()} disabled={submitting} className="px-3! py-2!"><Paperclip size={15} aria-hidden="true" />{t('Attach a file')}</SecondaryButton>
            <PrimaryButton type="submit" disabled={submitting || (!body.trim() && !file)}><Send size={15} aria-hidden="true" />{t('Send')}</PrimaryButton>
          </div>
          {file && (
            <div className="flex items-center gap-2 text-xs text-[#665D74]">
              <p className="min-w-0 [overflow-wrap:anywhere]">{file.name}</p>
              <button type="button" disabled={submitting} aria-label={t('Remove attachment')} className="shrink-0 rounded p-1 hover:bg-[#F3ECF8]" onClick={() => {
                fileInput.current.value = '';
                draftId.current = null;
                setFile(null);
              }}><X size={15} /></button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}

export default function PortalMessagesPage({ staff = false }) {
  const { t } = useLanguage();
  const { clients, refresh } = useCrm();
  const [params, setParams] = useSearchParams();
  const inbox = useChatResource(CHAT_PATH);
  const [freshThread, setFreshThread] = useState(null);
  const requestedClientId = staff ? params.get('client') : null;
  const requestedClient = clients.find(({ id }) => id === requestedClientId);
  const [clientId, setClientId] = useState(() => requestedClient?.id || '');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const existing = inbox.data?.threads || [];
  const threads = freshThread && !existing.some(({ id }) => id === freshThread.id) ? [freshThread, ...existing] : existing;
  const clientThread = requestedClient && threads.find((thread) => thread.clientId === requestedClient.id);
  const archived = params.has('tab') ? params.get('tab') === 'archive' : Boolean(clientThread?.archivedAt);
  const visible = threads.filter((thread) => Boolean(thread.archivedAt) === archived);
  const threadId = params.get('thread') || clientThread?.id;
  const selected = threadId || requestedClientId ? visible.find(({ id }) => id === threadId) : visible[0];

  function showArchives(show, id = '') {
    const next = new URLSearchParams(params);
    next.set('tab', show ? 'archive' : 'open');
    if (id) next.set('thread', id);
    else next.delete('thread');
    setParams(next, { replace: true });
  }

  function onThreadChanged(id, isArchived) {
    showArchives(isArchived, id);
    inbox.reload();
  }

  async function start(event) {
    event.preventDefault();
    const client = staff ? clientId : clients[0]?.id;
    if (!client || starting) return;
    setStarting(true);
    setError('');
    try {
      const { thread } = await requestWorkspace(CHAT_PATH, 'POST', { clientId: client });
      setFreshThread(thread);
      onThreadChanged(thread.id, Boolean(thread.archivedAt));
    } catch (failure) {
      if (failure.status === 401) refresh();
      setError(failure.message);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="space-y-5">
      {!staff && <PageHeader title={t('Messages')} subtitle={t('Chat with your consulting team and share files for your services.')} />}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(14rem,0.42fr)_minmax(0,1fr)]">
        <section aria-label={t('Conversations')} className="min-w-0 overflow-hidden rounded-2xl border border-[#ECE9F1] bg-white">
          <div className="flex flex-wrap gap-1 border-b border-[#ECE9F1] px-3 py-2">
            {[false, true].map((isArchived) => (
              <button key={String(isArchived)} type="button" aria-pressed={archived === isArchived} onClick={() => showArchives(isArchived)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${archived === isArchived ? 'bg-[#F3ECF8] text-plum-900' : 'text-[#665D74] hover:bg-[#F8F5FB]'}`}>
                {t(isArchived ? 'Archived' : 'Open conversations')}
              </button>
            ))}
          </div>
          <div className="space-y-2 p-3">
            <ChatError error={inbox.error} onRetry={inbox.reload} />
            {!inbox.data && !inbox.error && !visible.length && <p className="p-2 text-sm text-[#665D74]">{t('Loading conversations…')}</p>}
            {inbox.data && !visible.length && <p className="p-2 text-sm text-[#665D74]">{t(archived ? 'No archived conversations.' : 'No open conversations.')}</p>}
            <ul className="max-h-76 space-y-1 overflow-y-auto">
              {visible.map((thread) => (
                <li key={thread.id}>
                  <button type="button" aria-pressed={selected?.id === thread.id} onClick={() => showArchives(archived, thread.id)} className={`block w-full rounded-lg p-2.5 text-left ${selected?.id === thread.id ? 'bg-[#F3ECF8]' : 'hover:bg-[#F8F5FB]'}`}>
                    <span className="block truncate text-sm font-semibold">{staff ? thread.clientName : t('Shalom Solution team')}</span>
                    {thread.lastMessage && <span className="mt-1 block truncate text-xs text-[#665D74]">{thread.lastMessage}</span>}
                    {thread.lastMessageAt && <span className="mt-0.5 block text-xs text-[#665D74]"><MessageTime value={thread.lastMessageAt} /></span>}
                  </button>
                </li>
              ))}
            </ul>
            {inbox.data && (staff ? clients.length > 0 : threads.length === 0 && clients.length > 0 && !archived) && (
              <form className="space-y-2 border-t border-[#ECE9F1] pt-3" onSubmit={start}>
                {staff && (
                  <label className="auth-field">
                    {t('Client')}
                    <select required value={clientId} onChange={(event) => setClientId(event.target.value)}>
                      <option value="">{t('Choose a client')}</option>
                      {clients.map((client) => <option key={client.id} value={client.id}>{client.companyName}</option>)}
                    </select>
                  </label>
                )}
                <ChatError error={error} />
                <PrimaryButton type="submit" disabled={starting} className="w-full"><MessageSquare size={15} aria-hidden="true" />{t('Start conversation')}</PrimaryButton>
              </form>
            )}
          </div>
        </section>
        {selected ? <Conversation key={selected.id} selected={selected} staff={staff} onThreadChanged={onThreadChanged} /> : (
          <div className="grid min-h-64 place-items-center rounded-2xl border border-[#ECE9F1] bg-white p-5 text-center text-sm text-[#665D74]">
            {t('Select a conversation to read its messages.')}
          </div>
        )}
      </div>
    </div>
  );
}
