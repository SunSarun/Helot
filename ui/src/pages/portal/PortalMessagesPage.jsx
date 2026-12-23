import SelectableList, { RowCheck } from '../../components/ui/SelectableList';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, MessageSquare, MessageSquarePlus, MessageSquareX, Paperclip, Reply, RotateCcw, Search, Send, Trash2, X } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { AvatarMonogram, Modal, PrimaryButton, SearchInput, SecondaryButton } from '../../components/ui/Primitives';
import { initialsOf } from '../../lib/avatars';
import { MessageEditor } from '../../components/chat/MessageEditor';
import { RichText } from '../../components/chat/RichText';
import { ChatImage } from '../../components/chat/ChatImage';
import { plainText } from '../../lib/richText';
import DeleteAction from '../../components/ui/DeleteAction';
import { FileName, UploadStatus, UploadTrack } from '../../components/ui/UploadProgress';
import { useCrm } from '../../context/CrmContext';
import { downloadFile, filePayload, looksLikeImage } from '../../lib/crmFiles';
import { startUpload, useUploadSpot } from '../../lib/uploadProgress';
import { requestWorkspace } from '../../lib/workspaceApi';
import { useLanguage } from '../../locales/language';
import { dateLabel, timestampKey } from '../../lib/dates';
import './PortalMessagesPage.css';

const CLIENT_CHAT_PATH = '/chat';
const INTERNAL_CHAT_PATH = '/internal-chat';
const POLL_INTERVAL = 8000;

function mergeMessages(previous, recent) {
  const messages = new Map();
  for (const message of [...previous, ...recent]) messages.set(message.id, message);
  return [...messages.values()].sort((first, second) => first.createdAt.localeCompare(second.createdAt));
}

const previewable = (file) => looksLikeImage(file.name) && file.type.startsWith('image/') && file.type !== 'image/svg+xml';

// A picked image is previewed in the composer before it is sent. The URL is freed once the picture is drawn.
function PickedImage({ file }) {
  const [url] = useState(() => URL.createObjectURL(file));
  const [broken, setBroken] = useState(false);
  const release = () => URL.revokeObjectURL(url);
  if (broken) return <Paperclip size={13} className="shrink-0" aria-hidden="true" />;
  return <img src={url} alt="" onLoad={release} onError={() => { release(); setBroken(true); }} className="h-12 w-12 shrink-0 rounded-md border border-line object-cover" />;
}

// The file picked for the next message, on one line. While it uploads, this same row shows the progress,
// so the composer keeps its size from picking the file until the message is sent.
function AttachedFile({ file, target, disabled, onRemove }) {
  const { t } = useLanguage();
  const upload = useUploadSpot(target);
  return (
    <div className="relative flex min-w-0 max-w-full items-center gap-2 justify-self-start text-xs text-muted">
      {previewable(file)
        ? <PickedImage key={`${file.name}:${file.size}:${file.lastModified}`} file={file} />
        : <Paperclip size={13} className="shrink-0" aria-hidden="true" />}
      <FileName name={file.name} />
      {upload && <UploadStatus upload={upload} className="shrink-0 font-semibold text-brand-text" />}
      <button type="button" disabled={disabled} aria-label={t('Remove attachment')} className="shrink-0 rounded p-1 hover:bg-brand-soft" onClick={onRemove}><X size={15} /></button>
      {upload && <UploadTrack upload={upload} className="absolute inset-x-0 -bottom-1.5 h-1 rounded-full bg-tint" />}
    </div>
  );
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
        // The newest page is complete for its time range: a loaded message missing from it was deleted.
        const recentIds = new Set(result.messages.map(({ id }) => id));
        const since = result.nextBefore == null ? '' : result.messages[0].createdAt;
        const kept = previous.messages.filter((message) => recentIds.has(message.id) || message.createdAt < since);
        return { ...result, messages: mergeMessages(kept, result.messages), nextBefore: previous.nextBefore };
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

// Today's messages show the time only; the full date and time is in the tooltip.
function MessageTime({ value }) {
  const { formatDateTime } = useLanguage();
  const full = formatDateTime(value);
  if (!full) return null;
  return <time dateTime={value} title={full}>{formatDateTime(value, { today: true })}</time>;
}

function StartedOn({ value }) {
  const { t, formatDate } = useLanguage();
  const key = timestampKey(value);
  if (!key) return null;
  return t`Started ${formatDate(key, true, dateLabel(key))}`;
}

function ChatError({ error, onRetry }) {
  const { t } = useLanguage();
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
      {t(error)}
      {onRetry && <button type="button" className="font-semibold underline" onClick={onRetry}>{t('Retry')}</button>}
    </div>
  );
}

// Staff-to-staff and colleague chats are one-to-one conversations on /internal-chat.
const oneToOne = (mode) => mode === 'internal' || mode === 'colleagues';
// In Communications, staff end conversations and start new ones with New chat.
const staffChat = (mode) => mode === 'client' || mode === 'internal';
// Who a conversation is with, to spot several conversations with the same person.
const counterpart = (thread, mode) => (mode === 'client' ? thread.clientId : oneToOne(mode) ? thread.recipientId : 'team');

function threadName(thread, mode, t) {
  if (oneToOne(mode)) return thread.recipientName;
  if (mode === 'client') return thread.clientName;
  return t('Shalom Solution team');
}

function useViewportHeight(ref) {
  const [height, setHeight] = useState();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const main = element.closest('main');
    function update() {
      const top = element.getBoundingClientRect().top + window.scrollY;
      const padding = main ? parseFloat(getComputedStyle(main).paddingBottom) : NaN;
      const gap = Number.isFinite(padding) ? padding : 24;
      setHeight(Math.max(480, Math.floor(window.innerHeight - top - gap)));
    }
    update();
    const observer = new ResizeObserver(update);
    if (element.parentElement) observer.observe(element.parentElement);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [ref]);
  return height;
}

function QuotedMessage({ quote, onJump, compact = false }) {
  const { t } = useLanguage();
  const text = plainText(quote.body) || quote.fileName || t('Attachment');
  const content = (
    <>
      <span className="block truncate font-semibold">{quote.senderName}</span>
      <span className="mt-0.5 flex min-w-0 items-center gap-1 text-muted">
        {!quote.body && quote.fileName && <Paperclip size={12} className="shrink-0" aria-hidden="true" />}
        <span className={compact ? 'truncate' : 'line-clamp-2 [overflow-wrap:anywhere]'}>{text}</span>
      </span>
    </>
  );
  const className = 'chat-quote block w-full min-w-0 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-xs';
  return onJump
    ? <button type="button" className={`${className} hover:brightness-95`} onClick={onJump} aria-label={t`Show the message from ${quote.senderName}`}>{content}</button>
    : <div className={className}>{content}</div>;
}

const AUTOSAVE_DELAY = 900;
const AUTOSAVE_RETRY = 5000;
const MAX_MESSAGE = 5000;
const EMPTY_DRAFT = { body: '', replyToId: '' };

function Conversation({ selected, mode, chatPath, onThreadChanged, onDraftChanged, onBack, onStartNew }) {
  const { t } = useLanguage();
  const { refresh } = useCrm();
  const path = `${chatPath}/${encodeURIComponent(selected.id)}`;
  const conversation = useChatResource(path, true);
  const thread = conversation.data?.thread || selected;
  const messages = conversation.data?.messages || [];
  const lastId = messages.at(-1)?.id;
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [savedDraft, setSavedDraft] = useState(EMPTY_DRAFT);
  const [draftState, setDraftState] = useState(null);
  const [highlighted, setHighlighted] = useState('');
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // A file already streamed to the server is reused if sending the message needs a retry.
  const uploaded = useRef(null);
  const [paging, setPaging] = useState(false);
  const [actionError, setActionError] = useState('');
  const fileInput = useRef(null);
  const editor = useRef(null);
  const sending = useRef(false);
  const draftId = useRef(null);
  const scroller = useRef(null);
  const stayAtBottom = useRef(true);
  const highlightTimer = useRef(null);
  const saveQueue = useRef(Promise.resolve());
  const pendingDraft = useRef(null);
  const persistRef = useRef(null);
  const loadedIds = new Set(messages.map(({ id }) => id));
  const canCompose = !thread.archivedAt && thread.canSend !== false && Boolean(conversation.data);
  const replyToId = replyTo?.id || '';
  const tooLong = body.length > MAX_MESSAGE;
  const draftDirty = body !== savedDraft.body || replyToId !== savedDraft.replyToId;
  const hasSavedDraft = Boolean(savedDraft.body || savedDraft.replyToId);

  useEffect(() => {
    if (lastId && stayAtBottom.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [lastId]);

  useEffect(() => () => clearTimeout(highlightTimer.current), []);

  // Images load after the text, so keep the newest message in view when one appears.
  const keepNewestInView = useCallback(() => {
    if (stayAtBottom.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, []);

  // Keep the newest message in view when the transcript is resized or first shown on small screens.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => {
      if (stayAtBottom.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Restore the saved draft once. Later polls must not overwrite what is being typed.
  if (!draftLoaded && conversation.data) {
    setDraftLoaded(true);
    const draft = conversation.data.draft;
    if (draft) {
      setBody(draft.body);
      setReplyTo(draft.replyTo);
      setSavedDraft({ body: draft.body, replyToId: draft.replyTo?.id || '' });
      setDraftState({ state: 'saved', at: draft.updatedAt });
    }
  }

  // Draft saves run one at a time, and a send waits for them, so a late save cannot recreate a sent draft.
  const persistDraft = useCallback((next, { keepalive = false } = {}) => {
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        const { draft } = await requestWorkspace(`${path}/draft`, 'PUT', next, { keepalive });
        setSavedDraft(next);
        setDraftState(draft ? { state: 'saved', at: draft.updatedAt } : null);
        onDraftChanged();
      } catch (error) {
        if (error.status === 401) refresh();
        setDraftState({ state: 'error' });
      }
    });
    return saveQueue.current;
  }, [path, onDraftChanged, refresh]);

  useEffect(() => {
    persistRef.current = persistDraft;
  }, [persistDraft]);

  // Autosave shortly after typing stops. A failed save is retried, and a send or archive that fails
  // leaves the text unsaved, so saving resumes once it finishes.
  const saveFailed = draftState?.state === 'error' ? draftState : null;
  useEffect(() => {
    if (submitting) return undefined;
    if (!draftLoaded || !canCompose || !draftDirty || tooLong) {
      pendingDraft.current = null;
      return undefined;
    }
    const next = { body, replyToId };
    pendingDraft.current = next;
    const timer = setTimeout(() => {
      if (sending.current) return;
      pendingDraft.current = null;
      persistDraft(next);
    }, saveFailed ? AUTOSAVE_RETRY : AUTOSAVE_DELAY);
    return () => clearTimeout(timer);
  }, [body, replyToId, draftLoaded, canCompose, draftDirty, tooLong, persistDraft, submitting, saveFailed]);

  // Save immediately when the conversation closes or the page is hidden.
  useEffect(() => {
    function flush() {
      const next = pendingDraft.current;
      if (!next || sending.current) return;
      pendingDraft.current = null;
      persistRef.current?.(next, { keepalive: true });
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  function messageFailure(error) {
    if (error.status === 401) refresh();
    setActionError(error.message);
  }

  async function deleteMessage(messageId) {
    try {
      await requestWorkspace(`${path}/messages/${encodeURIComponent(messageId)}/delete`, 'POST');
    } catch (failure) {
      if (failure.status === 401) refresh();
      throw failure;
    }
    conversation.setData((previous) => previous && {
      ...previous,
      messages: previous.messages
        .filter(({ id }) => id !== messageId)
        .map((item) => (item.replyTo?.id === messageId ? { ...item, replyTo: null } : item)),
    });
    if (replyTo?.id === messageId) setReplyTo(null);
    onDraftChanged();
    return true;
  }

  function startReply(message) {
    draftId.current = null;
    setReplyTo({ id: message.id, senderName: message.senderName, body: plainText(message.body).slice(0, 160), fileName: message.fileName });
    editor.current?.focus();
  }

  function cancelReply() {
    if (!replyTo) return false;
    draftId.current = null;
    setReplyTo(null);
    editor.current?.focus();
    return true;
  }

  function jumpTo(id) {
    const element = document.getElementById(`chat-message-${id}`);
    if (!element) return;
    element.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    element.focus({ preventScroll: true });
    setHighlighted(id);
    clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlighted(''), 1600);
  }

  const onEditorChange = useCallback((markup) => {
    draftId.current = null;
    setBody(markup);
  }, []);

  async function send(event) {
    event?.preventDefault();
    if (sending.current || tooLong || (!body.trim() && !file) || thread.archivedAt || thread.canSend === false) return;
    sending.current = true;
    pendingDraft.current = null;
    setSubmitting(true);
    setActionError('');
    let progress = null;
    try {
      await saveQueue.current;
      draftId.current ||= crypto.randomUUID?.();
      let attachment = {};
      if (file) {
        if (uploaded.current?.file !== file) {
          progress = startUpload(path, [file]);
          uploaded.current = { file, ...await filePayload(file, progress.step(file)) };
        }
        attachment = { uploadId: uploaded.current.uploadId };
      }
      const { message } = await requestWorkspace(`${path}/messages`, 'POST', {
        body: body.trim(), requestId: draftId.current, replyToId, ...attachment,
      });
      uploaded.current = null;
      stayAtBottom.current = true;
      conversation.setData((previous) => ({ ...previous, thread, messages: mergeMessages(previous?.messages || [], [message]) }));
      if (fileInput.current) fileInput.current.value = '';
      draftId.current = null;
      editor.current?.setContent('');
      setBody('');
      setFile(null);
      setReplyTo(null);
      // The server discards the sender's saved draft when a message is sent.
      if (hasSavedDraft) onDraftChanged();
      setSavedDraft(EMPTY_DRAFT);
      setDraftState(null);
      conversation.reload();
    } catch (error) {
      messageFailure(error);
    } finally {
      sending.current = false;
      setSubmitting(false);
      progress?.end();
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

  async function startNew() {
    setActionError('');
    try {
      await onStartNew(thread);
    } catch (error) {
      messageFailure(error);
    }
  }

  async function toggleArchive() {
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    setActionError('');
    try {
      await saveQueue.current;
      const result = await requestWorkspace(path, 'PATCH', { archived: !thread.archivedAt });
      // Show the ended or reopened state now rather than at the next poll.
      if (result.thread) conversation.setData((previous) => previous && { ...previous, thread: { ...previous.thread, ...result.thread } });
      onThreadChanged(thread.id, Boolean(result.thread?.archivedAt ?? !thread.archivedAt));
    } catch (error) {
      messageFailure(error);
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  }

  const attachmentPath = (messageId) => `${path}/messages/${encodeURIComponent(messageId)}/attachment`;

  function download(messageId) {
    setActionError('');
    downloadFile(attachmentPath(messageId));
  }

  const draftMessage = tooLong ? null
    : draftState?.state === 'error' ? t('The draft could not be saved.')
      : draftDirty && (body.trim() || replyTo || hasSavedDraft) ? t('Saving draft…')
        : draftState?.state === 'saved' ? <>{t('Draft saved')} · <MessageTime value={draftState.at} /></> : null;

  return (
    <section className="chat-conversation flex h-full min-h-0 min-w-0 flex-1 flex-col" aria-label={t('Conversation')}>
      <header className="chat-header flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={onBack} aria-label={t('Back to conversations')} className="chat-secondary -ml-1 shrink-0 rounded-lg p-2 hover:bg-brand-softer lg:hidden"><ArrowLeft size={18} aria-hidden="true" /></button>
          <div className="min-w-0">
            <h2 id="chat-conversation-heading" tabIndex={-1} className="truncate text-base font-semibold outline-none">{threadName(thread, mode, t)}</h2>
            {(thread.subject || thread.archivedAt) && (
              <p className="mt-0.5 truncate text-xs text-muted">{[thread.subject, thread.archivedAt && t('Ended')].filter(Boolean).join(' · ')}</p>
            )}
          </div>
        </div>
        {staffChat(mode) && (
          <button type="button" disabled={submitting || !conversation.data} className="chat-secondary inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-brand-text hover:bg-brand-softer disabled:opacity-50" onClick={toggleArchive}>
            {thread.archivedAt ? <RotateCcw size={15} aria-hidden="true" /> : <MessageSquareX size={15} aria-hidden="true" />}
            {thread.archivedAt ? t('Reopen conversation') : t('End conversation')}
          </button>
        )}
      </header>
      {conversation.error && <div className="px-4 pt-3"><ChatError error={conversation.error} onRetry={conversation.reload} /></div>}
      <div ref={scroller} onScroll={(event) => {
        const element = event.currentTarget;
        stayAtBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 96;
      }} className="chat-transcript min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-5" role="log" aria-label={t('Messages')}>
        {!conversation.data && !conversation.error && <p className="text-sm text-muted">{t('Loading messages…')}</p>}
        {conversation.data && !messages.length && thread.canSend !== false && <p className="text-sm text-muted">{t('Send a message or attach a file to begin the conversation.')}</p>}
        {conversation.data?.nextBefore != null && (
          <div className="text-center"><PrimaryButton disabled={paging} onClick={loadEarlier} className="text-xs!">{t(paging ? 'Loading messages…' : 'Load earlier messages')}</PrimaryButton></div>
        )}
        {messages.map((message) => {
          const own = message.own ?? (message.senderType === (mode === 'portal' ? 'customer' : 'staff'));
          return (
            <div key={message.id} className={`group flex items-center gap-1.5 ${own ? 'flex-row-reverse' : ''}`}>
              <article id={`chat-message-${message.id}`} tabIndex={-1} data-highlighted={highlighted === message.id || undefined}
                className={`min-w-0 max-w-[88%] rounded-xl px-3 py-2 outline-none transition-shadow sm:max-w-[78%] ${own ? 'chat-sent bg-brand-soft' : 'chat-received bg-tint'} ${replyTo?.id === message.id ? 'chat-replying' : ''}`}>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <AvatarMonogram initials={initialsOf(message.senderName)} src={message.senderPhoto} size="xs" />{message.senderName}
                  </span><MessageTime value={message.createdAt} />
                </p>
                {message.replyTo && (
                  <div className="mt-1.5">
                    <QuotedMessage quote={message.replyTo} onJump={loadedIds.has(message.replyTo.id) ? () => jumpTo(message.replyTo.id) : undefined} />
                  </div>
                )}
                {message.body && <RichText body={message.body} className="mt-1 [overflow-wrap:anywhere] text-sm leading-relaxed" />}
                {message.fileName && looksLikeImage(message.fileName) && (
                  <ChatImage fileName={message.fileName} fileBytes={message.fileBytes} source={attachmentPath(message.id)} onDownload={() => download(message.id)} onLoad={keepNewestInView} />
                )}
                {message.fileName && (
                  <button type="button" className="auth-link mt-1.5 max-w-full text-xs font-semibold" onClick={() => download(message.id)}>
                    <Download size={14} className="shrink-0" aria-hidden="true" /><span className="[overflow-wrap:anywhere] text-left">{message.fileName}</span>
                  </button>
                )}
              </article>
              {message.canDelete && (
                <DeleteAction compact name={t('this message')} onDelete={() => deleteMessage(message.id)}
                  message={t('The message and any attached file disappear from this conversation for everyone. The data stays in the database.')}
                  className={`h-7! w-7! rounded-full! shadow-sm transition-opacity focus-visible:opacity-100 ${replyTo?.id === message.id ? '' : 'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'}`} />
              )}
              {canCompose && (
                <button type="button" onClick={() => startReply(message)} aria-label={t`Reply to ${message.senderName}`}
                  className={`chat-reply-action inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2 py-1 text-xs font-semibold text-body shadow-sm transition-opacity hover:bg-brand-soft focus-visible:opacity-100 ${replyTo?.id === message.id ? 'opacity-100' : 'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'}`}>
                  <Reply size={14} aria-hidden="true" /><span className="hidden sm:inline">{t('Reply')}</span>
                </button>
              )}
            </div>
          );
        })}
        {thread.archivedAt && conversation.data && (
          <p role="note" className="flex items-center gap-3 py-2 text-center text-xs text-muted">
            <span className="flex-1 border-t border-line" aria-hidden="true" />
            <span>{thread.endedBy ? t`${thread.endedBy} ended this conversation` : t('This conversation ended')} · <MessageTime value={thread.archivedAt} /></span>
            <span className="flex-1 border-t border-line" aria-hidden="true" />
          </p>
        )}
      </div>
      {actionError && <div className="px-4 pb-3"><ChatError error={actionError} /></div>}
      {thread.archivedAt && conversation.data && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
          <p className="text-sm text-muted">{t('This conversation has ended.')}</p>
          <div className="flex flex-wrap gap-2">
            {staffChat(mode) && (
              <SecondaryButton onClick={toggleArchive} disabled={submitting} className="chat-secondary px-3! py-2! text-xs!"><RotateCcw size={14} aria-hidden="true" />{t('Reopen conversation')}</SecondaryButton>
            )}
            {onStartNew && (
              <PrimaryButton onClick={startNew} disabled={submitting} className="chat-primary px-3! py-2! text-xs!"><MessageSquarePlus size={14} aria-hidden="true" />{t('Start a new conversation')}</PrimaryButton>
            )}
          </div>
        </div>
      )}
      {thread.canSend === false && !thread.archivedAt && <p className="border-t border-line px-4 py-3 text-sm text-muted">{t('This team member is no longer available.')}</p>}
      {!canCompose && conversation.data && hasSavedDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm text-muted">
          <p className="min-w-0 [overflow-wrap:anywhere]"><span className="font-semibold text-danger">{t('Draft')}:</span> {plainText(savedDraft.body)}</p>
          <button type="button" onClick={() => persistDraft(EMPTY_DRAFT)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold hover:bg-brand-softer">
            <Trash2 size={14} aria-hidden="true" />{t('Discard draft')}
          </button>
        </div>
      )}
      {canCompose && (
        <form onSubmit={send} className="chat-composer grid gap-2 border-t border-line px-3 py-3 sm:px-5">
          {replyTo && (
            <div className="flex items-start gap-2">
              <Reply size={15} className="mt-2 shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-xs font-semibold text-muted">{t('Replying to')}</p>
                <QuotedMessage quote={replyTo} compact onJump={loadedIds.has(replyTo.id) ? () => jumpTo(replyTo.id) : undefined} />
              </div>
              <button type="button" disabled={submitting} aria-label={t('Cancel reply')} className="shrink-0 rounded p-1 hover:bg-brand-soft" onClick={cancelReply}><X size={15} /></button>
            </div>
          )}
          <MessageEditor ref={editor} initialValue={body} disabled={submitting} label={t('Message')} placeholder={t('Write a message…')}
            onChange={onEditorChange} onSubmit={send} onEscape={cancelReply} />
          {file && <AttachedFile file={file} target={path} disabled={submitting} onRemove={() => {
            fileInput.current.value = '';
            draftId.current = null;
            setFile(null);
          }} />}
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileInput} type="file" className="hidden" onChange={(event) => { draftId.current = null; setFile(event.target.files[0] || null); }} />
            <SecondaryButton onClick={() => fileInput.current?.click()} disabled={submitting} className="chat-secondary px-3! py-2!"><Paperclip size={15} aria-hidden="true" />{t('Attach a file')}</SecondaryButton>
            <p className={`min-w-0 flex-1 text-xs ${tooLong ? 'font-semibold text-danger' : 'text-muted'}`} role="status">
              {tooLong ? t('This message is too long. Shorten it to send.')
                : submitting && file ? '' : draftMessage}
            </p>
            <PrimaryButton type="submit" disabled={submitting || tooLong || (!body.trim() && !file)} className="chat-primary ml-auto"><Send size={15} aria-hidden="true" />{t('Send')}</PrimaryButton>
          </div>
          {file && <p className="text-xs text-muted">{t('Attachments are not saved with drafts.')}</p>}
        </form>
      )}
    </section>
  );
}

function RecipientPicker({ recipients, internal, colleagues = false, selected, onSelect, disabled }) {
  const { t } = useLanguage();
  const id = useId();
  const pickerInput = useRef(null);
  const listId = id + '-results';
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const filter = query.trim().toLocaleLowerCase();
  const label = t(colleagues ? 'Colleague' : internal ? 'Team member' : 'Client');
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
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id={id}
          ref={pickerInput}
          role="combobox"
          type="text"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={activeId}
          className="pl-9! pr-9!"
          placeholder={t(colleagues ? 'Search by name' : internal ? 'Search by name or department' : 'Search by client name or code')}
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
        {!disabled && (selected || query) && <button type="button" aria-label={t('Clear search')} title={t('Clear search')}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-tint-strong"
          onClick={() => { onSelect(''); setQuery(''); setActiveIndex(-1); pickerInput.current?.focus(); }}>
          <X size={16} aria-hidden="true" />
        </button>}
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-line bg-surface shadow-lg">
          <ul id={listId} role="listbox" aria-label={label} className="max-h-48 overflow-y-auto">
            {matches.map((client, index) => (
              <li
                key={client.id}
                id={listId + '-' + index}
                role="option"
                aria-selected={index === activeIndex || (activeIndex === -1 && client.id === selected?.id)}
                className="flex min-h-10 cursor-pointer flex-wrap items-center justify-between gap-x-2 px-3 py-2 hover:bg-brand-softer aria-selected:bg-brand-soft"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(client)}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{client.name}</span>
                <span className="text-xs font-normal text-muted">{client.hint}</span>
              </li>
            ))}
          </ul>
          {!matches.length && <p role="status" className="px-3 py-2 font-normal text-muted">{t(colleagues ? 'No matching colleagues.' : internal ? 'No matching team members.' : 'No matching clients.')}</p>}
        </div>
      )}
    </div>
  );
}

const fieldClass = 'w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder-placeholder outline-none transition-all focus:border-brand-border/40 focus:bg-surface';
const MAX_SUBJECT = 120;

function NewChatDialog({ mode, chatPath, recipients, initialRecipientId, onClose, onStarted }) {
  const { t } = useLanguage();
  const { refresh } = useCrm();
  const id = useId();
  const client = mode === 'client';
  const [query, setQuery] = useState('');
  const [recipientId, setRecipientId] = useState(initialRecipientId || '');
  const [subject, setSubject] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const recipient = recipients.find((item) => item.id === recipientId);
  const filter = query.trim().toLocaleLowerCase();
  // A preselected client or colleague is listed first so it is in view; a later pick stays in place.
  const preselected = recipients.find((item) => item.id === initialRecipientId);
  const ordered = preselected ? [preselected, ...recipients.filter((item) => item !== preselected)] : recipients;
  const matches = ordered.filter(({ id: itemId, name, hint }) =>
    !filter || [name, hint, client ? itemId : ''].some((value) => value?.toLocaleLowerCase().includes(filter)));

  async function start(event) {
    event.preventDefault();
    if (!recipient || starting) return;
    setStarting(true);
    setError('');
    try {
      const { thread } = await requestWorkspace(chatPath, 'POST', {
        [client ? 'clientId' : 'recipientId']: recipient.id, subject: subject.trim(), new: true,
      });
      onStarted(thread);
    } catch (failure) {
      if (failure.status === 401) refresh();
      setError(failure.message);
      setStarting(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={t('New chat')}
      subtitle={t(client ? 'Start a new conversation with a client.' : 'Start a new conversation with a team member.')}>
      <form onSubmit={start} className="space-y-4">
        <fieldset disabled={starting} className="space-y-2">
          <legend className="mb-1.5 text-xs font-semibold text-body">{t(client ? 'Client' : 'Team member')}</legend>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} className={`${fieldClass} search-clearable pl-9! pr-9!`}
              onKeyDown={(event) => { if (event.key === 'Escape' && query) { event.stopPropagation(); setQuery(''); } }}
              aria-label={t(client ? 'Search by client name or code' : 'Search by name or department')}
              placeholder={t(client ? 'Search by client name or code' : 'Search by name or department')} />
            {query && (
              <button type="button" onClick={(event) => { setQuery(''); event.currentTarget.parentElement.querySelector('input')?.focus(); }}
                aria-label={t('Clear search')} title={t('Clear search')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-tint-strong hover:text-ink">
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          <div role="radiogroup" aria-label={t(client ? 'Client' : 'Team member')} className="max-h-56 divide-y divide-line-soft overflow-y-auto rounded-xl border border-line">
            {matches.map((item) => (
              <label key={item.id} className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-focus ${
                item.id === recipientId ? 'bg-brand-soft' : 'hover:bg-inset'}`}>
                <span className="flex min-w-0 items-center gap-2.5">
                  <input type="radio" name={id} value={item.id} checked={item.id === recipientId} onChange={() => setRecipientId(item.id)} className="h-4 w-4 shrink-0 accent-brand" />
                  <span className="min-w-0 truncate font-medium text-ink">{item.name}</span>
                </span>
                {item.hint && <span className="shrink-0 text-xs text-muted">{item.hint}</span>}
              </label>
            ))}
            {!matches.length && <p role="status" className="px-3 py-3 text-sm text-muted">{t(client ? 'No matching clients.' : 'No matching team members.')}</p>}
          </div>
        </fieldset>
        <div>
          <label htmlFor={`${id}-subject`} className="mb-1.5 block text-xs font-semibold text-body">{t('Topic (optional)')}</label>
          <input id={`${id}-subject`} maxLength={MAX_SUBJECT} disabled={starting} value={subject} onChange={(event) => setSubject(event.target.value)}
            placeholder={t('e.g. 2026 annual tax return')} className={fieldClass} />
        </div>
        <ChatError error={error} />
        <div className="flex justify-end gap-2.5">
          <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={!recipient || starting}><MessageSquarePlus size={15} aria-hidden="true" />{t('Start chat')}</PrimaryButton>
        </div>
      </form>
    </Modal>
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
      const payload = oneToOne(mode) ? { recipientId: recipient.id } : { clientId: recipient.id };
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
    <form className={portal ? 'space-y-2 border-t border-line pt-3' : 'w-full space-y-2 xl:w-auto xl:min-w-96 xl:max-w-lg xl:flex-1'} onSubmit={start}>
      <div className={portal ? undefined : 'grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_auto]'}>
        {!portal && <RecipientPicker recipients={recipients} internal={oneToOne(mode)} colleagues={mode === 'colleagues'} selected={recipient} disabled={starting} onSelect={(id) => {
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
  const { activeUser, clients } = useCrm();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const portal = mode === 'portal';
  const internal = oneToOne(mode);
  const inPortal = portal || mode === 'colleagues';
  const chatPath = internal ? INTERNAL_CHAT_PATH : CLIENT_CHAT_PATH;
  const inbox = useChatResource(chatPath);
  const shell = useRef(null);
  const shellHeight = useViewportHeight(shell);
  const [freshThread, setFreshThread] = useState(null);
  const [newChat, setNewChat] = useState(null);
  const tracksEnded = mode !== 'colleagues';
  const requestedClientId = mode === 'client' ? params.get('client') : null;
  const requestedClient = clients.find(({ id }) => id === requestedClientId);
  const existing = inbox.data?.threads || [];
  const threads = freshThread && !existing.some(({ id }) => id === freshThread.id) ? [freshThread, ...existing] : existing;
  // A client link opens that client's open conversation, or the New chat window when none is open.
  const clientThread = requestedClient && threads.find((thread) => thread.clientId === requestedClient.id && !thread.archivedAt);
  const askNewChat = staffChat(mode) && Boolean(inbox.data && requestedClient && !clientThread && !params.get('thread'));
  const newChatFor = newChat ?? (askNewChat ? { recipientId: requestedClient.id } : null);
  const archived = tracksEnded && params.get('tab') === 'archive';
  const visible = threads.filter((thread) => Boolean(thread.archivedAt) === archived);
  const threadId = params.get('thread') || clientThread?.id;
  const selected = threadId || requestedClientId ? visible.find(({ id }) => id === threadId) : visible[0];
  // With several conversations, search them by name, topic or latest message.
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const listed = query
    ? visible.filter((thread) => [threadName(thread, mode, t), thread.subject, thread.lastMessage].some((text) => text?.toLowerCase().includes(query)))
    : visible;
  const recipients = internal
    ? (inbox.data?.members ?? []).map(({ id, name, department }) => ({ id, name, hint: department ? t(department) : '' }))
    : clients.map(({ id, companyName, code }) => ({ id, name: companyName, hint: code }));

  function showArchives(show, id = '') {
    const next = new URLSearchParams(params);
    if (tracksEnded) next.set('tab', show ? 'archive' : 'open');
    if (id) next.set('thread', id);
    else next.delete('thread');
    // Opening a conversation from the list adds a history entry so the system back gesture returns to the list.
    const opening = Boolean(id) && !params.get('thread');
    setParams(next, opening ? { state: { openedConversation: true } } : { replace: true, state: location.state });
  }

  function onThreadChanged(id, isArchived) {
    showArchives(isArchived, id);
    inbox.reload();
  }

  const hasOpen = threads.some((thread) => !thread.archivedAt);
  const startConversation = inbox.data && recipients.length > 0 && (!portal || (!hasOpen && !archived)) && (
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

  function closeNewChat() {
    setNewChat(null);
    if (requestedClientId) {
      const next = new URLSearchParams(params);
      next.delete('client');
      setParams(next, { replace: true });
    }
  }

  function startedNewChat(thread) {
    setNewChat(null);
    setFreshThread(thread);
    onThreadChanged(thread.id, Boolean(thread.archivedAt));
  }

  // "Start a new conversation" under an ended one: staff pick in New chat, the portal starts one with the team.
  const startNewFrom = staffChat(mode)
    ? (thread) => setNewChat({ recipientId: counterpart(thread, mode) })
    : portal && recipients.length > 0
      ? async () => {
        const { thread } = await requestWorkspace(chatPath, 'POST', { clientId: recipients[0].id });
        startedNewChat(thread);
      }
      : undefined;
  const repeated = new Set();
  const seen = new Set();
  for (const thread of threads) {
    const key = counterpart(thread, mode);
    if (seen.has(key)) repeated.add(key);
    seen.add(key);
  }
  const newChatButton = staffChat(mode) && inbox.data && recipients.length > 0 && (
    <PrimaryButton onClick={() => setNewChat({ recipientId: '' })} className="chat-primary min-h-10.5 shrink-0">
      <MessageSquarePlus size={15} aria-hidden="true" />{t('New chat')}
    </PrimaryButton>
  );
  const inlineStart = mode === 'colleagues' ? startConversation : null;

  function backToList() {
    if (location.state?.openedConversation) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(params);
    next.delete('thread');
    next.delete('client');
    setParams(next, { replace: true });
  }

  // Small screens show either the list or the open conversation.
  const conversationOpen = Boolean(selected && (params.get('thread') || clientThread));
  const previouslyOpen = useRef(conversationOpen);
  const lastThreadId = useRef(selected?.id);
  const openThreadId = conversationOpen ? selected?.id : undefined;

  useEffect(() => {
    if (openThreadId) lastThreadId.current = openThreadId;
  }, [openThreadId]);

  // Move focus with the view on small screens, where the other pane is hidden.
  useEffect(() => {
    if (previouslyOpen.current === conversationOpen) return;
    previouslyOpen.current = conversationOpen;
    if (!window.matchMedia('(max-width: 1023.98px)').matches) return;
    const target = conversationOpen
      ? document.getElementById('chat-conversation-heading')
      : document.querySelector(`[data-thread-id="${CSS.escape(lastThreadId.current || '')}"]`);
    target?.focus();
  }, [conversationOpen]);

  return (
    <div className="chat-page flex flex-col">
      {inPortal && <h1 className="sr-only">{t('Messages')}</h1>}
      {(tabs || newChatButton || inlineStart) && (
        <div className="chat-toolbar flex flex-wrap items-start justify-between gap-3 border-b p-2.5">
          {tabs}
          {newChatButton}
          {/* On small screens an open conversation needs the room; the picker returns with the list. */}
          {inlineStart && <div className={`contents ${conversationOpen ? 'max-lg:hidden' : ''}`}>{inlineStart}</div>}
        </div>
      )}
      {newChatFor && (
        <NewChatDialog key={newChatFor.recipientId || 'new-chat'} mode={mode} chatPath={chatPath} recipients={recipients}
          initialRecipientId={newChatFor.recipientId} onClose={closeNewChat} onStarted={startedNewChat} />
      )}
      <div ref={shell} style={{ height: shellHeight }} className="chat-shell flex min-h-120 overflow-hidden bg-surface">
        <section aria-label={t('Conversations')} className={`chat-inbox min-h-0 w-full shrink-0 flex-col border-line lg:flex lg:w-80 lg:border-r xl:w-96 ${conversationOpen ? 'hidden' : 'flex'}`}>
          {tracksEnded && <div className="chat-header flex flex-wrap gap-1 border-b border-line px-3 py-2">
            {[false, true].map((isArchived) => (
              <button key={String(isArchived)} type="button" aria-pressed={archived === isArchived} onClick={() => showArchives(isArchived)} className={`chat-filter rounded-lg px-3 py-2 text-xs font-semibold ${archived === isArchived ? 'bg-brand-soft text-brand-text' : 'text-muted hover:bg-brand-softer'}`}>
                {t(isArchived ? 'Ended' : 'Open conversations')}
              </button>
            ))}
          </div>}
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
            <ChatError error={inbox.error} onRetry={inbox.reload} />
            {!inbox.data && !inbox.error && !visible.length && <p className="p-2 text-sm text-muted">{t('Loading conversations…')}</p>}
            {(query || visible.length > (staffChat(mode) ? 0 : 1)) && <SearchInput value={search} onChange={setSearch} placeholder="Search conversations" />}
            {visible.length > 0 && !listed.length && <p className="p-2 text-sm text-muted">{t('No conversations match your search.')}</p>}
            {inbox.data && !visible.length && <p className="p-2 text-sm text-muted">{t(archived ? 'No ended conversations.' : 'No open conversations.')}</p>}
            <SelectableList off={!staffChat(mode)} rows={listed} kind={chatPath} reload={inbox.reload}
              describe={r => [threadName(r, mode, t), r.subject].filter(Boolean).join(' · ')}>
              <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                {listed.map((thread) => (
                  <li key={thread.id} className="flex items-center gap-1">
                    <RowCheck row={thread} />
                    <button type="button" data-thread-id={thread.id} aria-pressed={selected?.id === thread.id} onClick={() => showArchives(archived, thread.id)} className={`chat-thread block min-w-0 flex-1 rounded-lg p-2.5 text-left ${selected?.id === thread.id ? 'bg-brand-soft' : 'hover:bg-brand-softer'}`}>
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold">{threadName(thread, mode, t)}</span>
                        {thread.lastMessageAt && <span className="shrink-0 text-[11px] text-muted"><MessageTime value={thread.lastMessageAt} /></span>}
                      </span>
                      {(thread.subject || repeated.has(counterpart(thread, mode))) && (
                        <span className="mt-0.5 block truncate text-xs font-semibold text-brand-text">{thread.subject || <StartedOn value={thread.createdAt} />}</span>
                      )}
                      {thread.draft
                        ? <span className="mt-1 block truncate text-xs"><span className="chat-draft-label font-semibold text-danger">{t('Draft')}:</span> <span className="text-muted">{plainText(thread.draft) || '…'}</span></span>
                        : thread.lastMessage && <span className="mt-1 block truncate text-xs text-muted">{plainText(thread.lastMessage) || thread.lastMessage}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </SelectableList>
            {inbox.data && internal && !recipients.length && <p className="p-2 text-sm text-muted">
              {mode !== 'colleagues' ? t('No team members are available.') : activeUser.companyRole === 'Admin'
                ? <>{t('No colleagues are on the portal yet.')} <Link to="/portal/settings#colleagues" className="font-semibold text-brand-text underline-offset-4 hover:underline">{t('Invite colleagues in Settings.')}</Link></>
                : t('No colleagues are on the portal yet. Ask your company admin to invite them.')}
            </p>}
            {portal && startConversation}
          </div>
        </section>
        <div className={`min-h-0 min-w-0 flex-1 lg:flex ${conversationOpen ? 'flex' : 'hidden'}`}>
          {selected ? (
            <Conversation key={selected.id} selected={selected} mode={mode} chatPath={chatPath} onThreadChanged={onThreadChanged}
              onDraftChanged={inbox.reload} onBack={backToList} onStartNew={startNewFrom} />
          ) : (
            <div className="chat-empty grid flex-1 place-items-center p-5 text-center text-sm text-muted">
              <div>
                <MessageSquare size={28} className="mx-auto mb-2 opacity-60" aria-hidden="true" />
                {t('Select a conversation to read its messages.')}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
