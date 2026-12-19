import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Archive, ArchiveRestore, Download, MessageSquare, Paperclip, Search, Send, X } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { PageHeader, PrimaryButton, SecondaryButton } from '../../components/ui/Primitives';
import { useCrm } from '../../context/CrmContext';
import { downloadFile, filePayload } from '../../lib/crmFiles';
import { requestWorkspace } from '../../lib/workspaceApi';
import { useLanguage } from '../../locales/language';

const CLIENT_CHAT_PATH = '/chat';
const INTERNAL_CHAT_PATH = '/internal-chat';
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
      if ([401, 403, 404].includes(failure.status)) setData(null);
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

function threadName(thread, mode, t) {
  if (mode === 'internal') return thread.recipientName;
  if (mode === 'client') return thread.clientName;
  return t('Shalom Solution team');
}

function Conversation({ selected, mode, chatPath, onThreadChanged }) {
  const { t } = useLanguage();
  const { refresh } = useCrm();
  const path = `${chatPath}/${encodeURIComponent(selected.id)}`;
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
    if (sending.current || (!body.trim() && !file) || thread.archivedAt || thread.canSend === false) return;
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
    <section className="chat-conversation flex min-h-105 min-w-0 flex-col rounded-2xl border border-[#ECE9F1] bg-white" aria-label={t('Conversation')}>
      <header className="chat-header flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-[#ECE9F1] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="break-words text-base font-bold">{threadName(thread, mode, t)}</h2>
          {thread.archivedAt && <p className="mt-0.5 text-xs text-[#665D74]">{t('Archived conversation')}</p>}
        </div>
        {mode === 'client' && (
          <button type="button" disabled={submitting || !conversation.data} className="chat-secondary inline-flex items-center gap-2 rounded-lg border border-[#E7E0ED] px-3 py-2 text-xs font-semibold text-plum-900 hover:bg-[#F8F5FB] disabled:opacity-50" onClick={toggleArchive}>
            {thread.archivedAt ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
            {thread.archivedAt ? t('Restore conversation') : t('Archive conversation')}
          </button>
        )}
      </header>
      {conversation.error && <div className="px-4 pt-3"><ChatError error={conversation.error} onRetry={conversation.reload} /></div>}
      <div ref={scroller} onScroll={(event) => {
        const element = event.currentTarget;
        stayAtBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 96;
      }} className="chat-transcript max-h-[min(52vh,39rem)] min-h-36 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5" role="log" aria-label={t('Messages')}>
        {!conversation.data && !conversation.error && <p className="text-sm text-[#665D74]">{t('Loading messages…')}</p>}
        {conversation.data && !messages.length && thread.canSend !== false && <p className="text-sm text-[#665D74]">{t('Send a message or attach a file to begin the conversation.')}</p>}
        {conversation.data?.nextBefore != null && (
          <div className="text-center"><PrimaryButton disabled={paging} onClick={loadEarlier} className="text-xs!">{t(paging ? 'Loading messages…' : 'Load earlier messages')}</PrimaryButton></div>
        )}
        {messages.map((message) => {
          const own = message.own ?? (message.senderType === (mode === 'portal' ? 'customer' : 'staff'));
          return (
            <article key={message.id} className={`w-fit max-w-[92%] rounded-xl px-3 py-2 sm:max-w-[82%] ${own ? 'chat-sent ml-auto bg-[#F3ECF8]' : 'chat-received bg-[#F5F4F8]'}`}>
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
      {thread.canSend === false && <p className="border-t border-[#ECE9F1] px-4 py-3 text-sm text-[#665D74]">{t('This team member is no longer available.')}</p>}
      {!thread.archivedAt && thread.canSend !== false && conversation.data && (
        <form onSubmit={send} className="grid gap-2 border-t border-[#ECE9F1] px-4 py-3 sm:px-5">
          <label className="auth-field">
            {t('Message')}
            <textarea value={body} onChange={(event) => { draftId.current = null; setBody(event.target.value); }} rows={3} maxLength={5000} placeholder={t('Write a message…')} disabled={submitting} />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input ref={fileInput} type="file" className="hidden" onChange={(event) => { draftId.current = null; setFile(event.target.files[0] || null); }} />
            <SecondaryButton onClick={() => fileInput.current?.click()} disabled={submitting} className="chat-secondary px-3! py-2!"><Paperclip size={15} aria-hidden="true" />{t('Attach a file')}</SecondaryButton>
            <PrimaryButton type="submit" disabled={submitting || (!body.trim() && !file)} className="chat-primary"><Send size={15} aria-hidden="true" />{t('Send')}</PrimaryButton>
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

function RecipientPicker({ recipients, internal, selected, onSelect, disabled }) {
  const { t } = useLanguage();
  const id = useId();
  const listId = id + '-results';
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const filter = query.trim().toLocaleLowerCase();
  const label = t(internal ? 'Team member' : 'Client');
  const matches = recipients.filter(({ name, hint, id }) =>
    !filter || [name, hint, internal ? '' : id].some((value) => value?.toLocaleLowerCase().includes(filter)),
  );
  const activeId = open && matches[activeIndex] ? listId + '-' + activeIndex : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function choose(client) {
    onSelect(client.id);
    setQuery('');
    close();
  }

  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      if (!matches.length) return;
      const next = event.key === 'ArrowDown' ? activeIndex + 1 : (activeIndex < 0 ? matches.length - 1 : activeIndex - 1);
      setActiveIndex(Math.max(0, Math.min(matches.length - 1, next)));
    } else if (open && event.key === 'Enter') {
      event.preventDefault();
      const client = matches[activeIndex] || (matches.length === 1 ? matches[0] : null);
      if (client) choose(client);
    } else if (open && event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className="chat-recipient auth-field relative min-w-0">
      <label htmlFor={id} className="sr-only">{label}</label>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#665D74]" aria-hidden="true" />
        <input
          id={id}
          role="combobox"
          type="text"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={activeId}
          className="pl-9!"
          placeholder={t(internal ? 'Search by name or department' : 'Search by client name or code')}
          value={selected?.name ?? query}
          disabled={disabled}
          onFocus={(event) => { setOpen(true); if (selected) event.target.select(); }}
          onClick={() => setOpen(true)}
          onBlur={close}
          onChange={(event) => {
            onSelect('');
            setQuery(event.target.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-[#ECE9F1] bg-white shadow-lg">
          <ul id={listId} role="listbox" aria-label={label} className="max-h-48 overflow-y-auto">
            {matches.map((client, index) => (
              <li
                key={client.id}
                id={listId + '-' + index}
                role="option"
                aria-selected={index === activeIndex || (activeIndex === -1 && client.id === selected?.id)}
                className="flex min-h-10 cursor-pointer flex-wrap items-center justify-between gap-x-2 px-3 py-2 hover:bg-plum-50 aria-selected:bg-plum-100"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(client)}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{client.name}</span>
                <span className="text-xs font-normal text-[#665D74]">{client.hint}</span>
              </li>
            ))}
          </ul>
          {!matches.length && <p role="status" className="px-3 py-2 font-normal text-[#665D74]">{t(internal ? 'No matching team members.' : 'No matching clients.')}</p>}
        </div>
      )}
    </div>
  );
}

function StartConversation({ mode, chatPath, recipients, requestedClientId, onStarted }) {
  const { t } = useLanguage();
  const { refresh } = useCrm();
  const [recipientId, setRecipientId] = useState(requestedClientId || '');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const portal = mode === 'portal';
  const recipient = portal ? recipients[0] : recipients.find(({ id }) => id === recipientId);

  async function start(event) {
    event.preventDefault();
    if (!recipient || starting) return;
    setStarting(true);
    setError('');
    try {
      const payload = mode === 'internal' ? { recipientId: recipient.id } : { clientId: recipient.id };
      const { thread } = await requestWorkspace(chatPath, 'POST', payload);
      onStarted(thread);
    } catch (failure) {
      if (failure.status === 401) refresh();
      setError(failure.message);
    } finally {
      setStarting(false);
    }
  }

  return (
    <form className={portal ? 'space-y-2 border-t border-[#ECE9F1] pt-3' : 'w-full space-y-2 xl:w-auto xl:min-w-96 xl:max-w-lg xl:flex-1'} onSubmit={start}>
      <div className={portal ? undefined : 'grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_auto]'}>
        {!portal && <RecipientPicker recipients={recipients} internal={mode === 'internal'} selected={recipient} disabled={starting} onSelect={(id) => {
          setRecipientId(id);
          setError('');
        }} />}
        <PrimaryButton type="submit" disabled={starting || !recipient} className="chat-primary min-h-10.5 w-full"><MessageSquare size={15} aria-hidden="true" />{t('Start conversation')}</PrimaryButton>
      </div>
      <ChatError error={error} />
    </form>
  );
}

export default function PortalMessagesPage({ mode = 'portal', tabs }) {
  const { t } = useLanguage();
  const { clients } = useCrm();
  const [params, setParams] = useSearchParams();
  const portal = mode === 'portal';
  const internal = mode === 'internal';
  const chatPath = internal ? INTERNAL_CHAT_PATH : CLIENT_CHAT_PATH;
  const inbox = useChatResource(chatPath);
  const [freshThread, setFreshThread] = useState(null);
  const requestedClientId = mode === 'client' ? params.get('client') : null;
  const requestedClient = clients.find(({ id }) => id === requestedClientId);
  const existing = inbox.data?.threads || [];
  const threads = freshThread && !existing.some(({ id }) => id === freshThread.id) ? [freshThread, ...existing] : existing;
  const clientThread = requestedClient && threads.find((thread) => thread.clientId === requestedClient.id);
  const archived = !internal && (params.has('tab') ? params.get('tab') === 'archive' : Boolean(clientThread?.archivedAt));
  const visible = threads.filter((thread) => Boolean(thread.archivedAt) === archived);
  const threadId = params.get('thread') || clientThread?.id;
  const selected = threadId || requestedClientId ? visible.find(({ id }) => id === threadId) : visible[0];
  const recipients = internal
    ? (inbox.data?.members ?? []).map(({ id, name, department }) => ({ id, name, hint: t(department) }))
    : clients.map(({ id, companyName, code }) => ({ id, name: companyName, hint: code }));

  function showArchives(show, id = '') {
    const next = new URLSearchParams(params);
    if (!internal) next.set('tab', show ? 'archive' : 'open');
    if (id) next.set('thread', id);
    else next.delete('thread');
    setParams(next, { replace: true });
  }

  function onThreadChanged(id, isArchived) {
    showArchives(isArchived, id);
    inbox.reload();
  }

  const startConversation = inbox.data && recipients.length > 0 && (!portal || (!threads.length && !archived)) && (
    <StartConversation
      key={requestedClientId}
      mode={mode}
      chatPath={chatPath}
      recipients={recipients}
      requestedClientId={requestedClientId}
      onStarted={(thread) => {
        setFreshThread(thread);
        onThreadChanged(thread.id, Boolean(thread.archivedAt));
      }}
    />
  );

  return (
    <div className="space-y-5">
      {portal ? (
        <PageHeader title={t('Messages')} subtitle={t('Chat with your consulting team and share files for your services.')} />
      ) : (tabs || startConversation) && (
        <div className="chat-toolbar flex flex-wrap items-start justify-between gap-3 rounded-xl border p-2.5">
          {tabs}
          {startConversation}
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(14rem,0.42fr)_minmax(0,1fr)]">
        <section aria-label={t('Conversations')} className="chat-inbox min-w-0 overflow-hidden rounded-2xl border border-[#ECE9F1] bg-white">
          {!internal && <div className="chat-header flex flex-wrap gap-1 border-b border-[#ECE9F1] px-3 py-2">
            {[false, true].map((isArchived) => (
              <button key={String(isArchived)} type="button" aria-pressed={archived === isArchived} onClick={() => showArchives(isArchived)} className={`chat-filter rounded-lg px-3 py-2 text-xs font-semibold ${archived === isArchived ? 'bg-[#F3ECF8] text-plum-900' : 'text-[#665D74] hover:bg-[#F8F5FB]'}`}>
                {t(isArchived ? 'Archived' : 'Open conversations')}
              </button>
            ))}
          </div>}
          <div className="space-y-2 p-3">
            <ChatError error={inbox.error} onRetry={inbox.reload} />
            {!inbox.data && !inbox.error && !visible.length && <p className="p-2 text-sm text-[#665D74]">{t('Loading conversations…')}</p>}
            {inbox.data && !visible.length && <p className="p-2 text-sm text-[#665D74]">{t(archived ? 'No archived conversations.' : 'No open conversations.')}</p>}
            <ul className="max-h-76 space-y-1 overflow-y-auto">
              {visible.map((thread) => (
                <li key={thread.id}>
                  <button type="button" aria-pressed={selected?.id === thread.id} onClick={() => showArchives(archived, thread.id)} className={`chat-thread block w-full rounded-lg p-2.5 text-left ${selected?.id === thread.id ? 'bg-[#F3ECF8]' : 'hover:bg-[#F8F5FB]'}`}>
                    <span className="block truncate text-sm font-semibold">{threadName(thread, mode, t)}</span>
                    {thread.lastMessage && <span className="mt-1 block truncate text-xs text-[#665D74]">{thread.lastMessage}</span>}
                    {thread.lastMessageAt && <span className="mt-0.5 block text-xs text-[#665D74]"><MessageTime value={thread.lastMessageAt} /></span>}
                  </button>
                </li>
              ))}
            </ul>
            {inbox.data && internal && !recipients.length && <p className="p-2 text-sm text-[#665D74]">{t('No team members are available.')}</p>}
            {portal && startConversation}
          </div>
        </section>
        {selected ? <Conversation key={selected.id} selected={selected} mode={mode} chatPath={chatPath} onThreadChanged={onThreadChanged} /> : (
          <div className="chat-empty grid min-h-64 place-items-center rounded-2xl border border-[#ECE9F1] bg-white p-5 text-center text-sm text-[#665D74]">
            {t('Select a conversation to read its messages.')}
          </div>
        )}
      </div>
    </div>
  );
}
