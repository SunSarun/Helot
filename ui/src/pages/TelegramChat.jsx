import { Fragment, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Bell, Bot, ChevronDown, CirclePlay, CircleStop, Contact, FileText, Image, MapPin, Megaphone, MessageCircleQuestion, Mic, Phone, Send, Smile, Video,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';
import { dateLabel, timestampKey, todayKey } from '../lib/dates';
import { initialsOf } from '../lib/avatars';
import { telegramFilters } from '../lib/listFilters';
import { useListFilters, withoutParams } from '../lib/useListFilters';
import FilterBar from '../components/ui/FilterBar';
import { AvatarMonogram, PrimaryButton, SecondaryButton, StatusBadge } from '../components/ui/Primitives';
import { TelegramSubscribersButton } from './TelegramSubscribers';

const path = '/telegram-chat';

// Who is writing (the "who" of a conversation): the same colour on the picture and the badge.
const PEOPLE = {
  client: { label: 'Client', variant: 'Active', bg: 'bg-brand-soft', text: 'text-brand-text' },
  staff: { label: 'Staff', variant: 'Submitted', bg: 'bg-teal-soft', text: 'text-teal' },
  unknown: { label: 'Not linked', variant: 'Pending', bg: 'bg-warning-soft', text: 'text-warning' },
};
const position = (thread, t) => thread.jobTitle || (thread.primary ? t('Primary contact') : '');

// Where a conversation began and ended (the "kind" of a message, see crm/telegram_chat.py).
const MARKS = {
  start: { label: 'Conversation started', detail: 'Pressed Start in the bot', icon: CirclePlay },
  stopped: { label: 'Conversation ended', detail: 'Sent /stop', icon: CircleStop },
  blocked: { label: 'Conversation ended', detail: 'Blocked or deleted the bot', icon: CircleStop },
};
// What the person sent when it is not only text. The CRM keeps the caption or name, not the file itself.
const ATTACHMENTS = {
  photo: { label: 'Photo', icon: Image }, video: { label: 'Video', icon: Video }, voice: { label: 'Voice message', icon: Mic },
  audio: { label: 'Audio', icon: Mic }, file: { label: 'File', icon: FileText }, sticker: { label: 'Sticker', icon: Smile },
  location: { label: 'Location', icon: MapPin }, contact: { label: 'Contact card', icon: Contact },
  phone: { label: 'Shared their phone number', icon: Phone }, other: { label: 'Something only Telegram can show', icon: MessageCircleQuestion },
};
// What the CRM sent by itself or from another page.
const SOURCES = {
  bot: { label: 'Automatic reply', icon: Bot }, notification: { label: 'CRM notification', icon: Bell },
  bill: { label: 'CRM notification', icon: Bell }, campaign: { label: 'Campaign', icon: Megaphone },
  consultation: { label: 'Consultation update', icon: Send },
};

// Joins pages and refreshes of one conversation. Newer copies win, because a message's status can change.
function mergeMessages(older, newer) {
  const all = new Map([...older, ...newer].map((message) => [message.id, message]));
  const order = (a, b) => (a.at === b.at ? (a.id < b.id ? -1 : 1) : a.at < b.at ? -1 : 1);
  return [...all.values()].sort(order);
}

function Entry({ message, name }) {
  const { t, formatDateTime } = useLanguage();
  const incoming = message.status === 'Received';
  const { label, icon: Icon } = (incoming ? ATTACHMENTS : SOURCES)[message.kind] || {};
  return <article className={`w-fit max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${incoming ? 'bg-surface' : `ml-auto ${label && message.kind !== 'consultation' ? 'bg-tint' : 'bg-brand-soft'}`}`}>
    {label && <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
      <Icon size={14} className="shrink-0" aria-hidden="true" />{t(label)}{message.kind === 'campaign' && message.sender && ` · ${message.sender}`}
    </p>}
    {message.text && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p>}
    <p className="mt-1 text-xs text-muted">{incoming ? name : (message.kind !== 'campaign' && message.sender) || t('Bot')} · {formatDateTime(message.at)}
      {!incoming && <> · {t(message.status)}</>}
    </p>
    {message.error && <p className="text-xs text-danger">{t(message.error)}</p>}
  </article>;
}

function Mark({ message }) {
  const { t, formatDateTime } = useLanguage();
  const { label, detail, icon: Icon } = MARKS[message.kind];
  const started = message.kind === 'start';
  return <div className="flex items-center gap-3 py-1">
    <span className="h-px flex-1 bg-line" aria-hidden="true" />
    <p className={`rounded-xl px-3 py-1.5 text-center text-xs ${started ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
      <span className="flex items-center justify-center gap-1.5 font-semibold"><Icon size={14} aria-hidden="true" />{t(label)}</span>
      <span className="block">{t(detail)} · {formatDateTime(message.at)}</span>
    </p>
    <span className="h-px flex-1 bg-line" aria-hidden="true" />
  </div>;
}

function Person({ thread }) {
  const { bg, text } = PEOPLE[thread.who];
  return <AvatarMonogram size="circle" initials={initialsOf(thread.name)} bg={bg} text={text} />;
}

// Everything the CRM knows about the person, under the conversation's heading.
function Details({ thread }) {
  const { t } = useLanguage();
  const rows = [
    ['Company', thread.company && (thread.clientId
      ? <Link className="font-semibold text-brand-text underline-offset-4 hover:underline" to={`/clients/${encodeURIComponent(thread.clientId)}`}>{thread.company}</Link> : thread.company)],
    ['Role', thread.who === 'staff' ? t(thread.role) : position(thread, t)],
    ['Agent', thread.agent],
    ['Phone', thread.phone],
    ['Email', thread.email],
    ['Telegram name', [thread.telegramName, thread.username && `@${thread.username}`].filter(Boolean).join(' · ')],
  ].filter(([, value]) => value);
  return <dl className="grid gap-x-6 gap-y-2 border-b border-line bg-inset px-4 py-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
    {rows.map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-xs text-muted">{t(label)}</dt><dd className="[overflow-wrap:anywhere]">{value}</dd>
    </div>)}
  </dl>;
}

function Conversation({ thread, messages, nextBefore, loadEarlier, botId, configured, back, refresh }) {
  const { t, formatDate, formatDateTime } = useLanguage();
  const { permissions } = useCrm().activeUser;
  const detailsId = useId();
  const [details, setDetails] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const pending = useRef(null);
  const transcript = useRef(null);
  const [paging, setPaging] = useState(false);
  const fromBottom = useRef(null);
  const latest = messages.at(-1)?.id;
  const oldest = messages[0]?.id;

  useLayoutEffect(() => {
    const box = transcript.current;
    box.scrollTop = box.scrollHeight;
  }, [latest]);
  // Older messages go in above, and what was on screen stays in place.
  useLayoutEffect(() => {
    if (fromBottom.current === null) return;
    const box = transcript.current;
    box.scrollTop = box.scrollHeight - fromBottom.current;
    fromBottom.current = null;
  }, [oldest]);

  async function showEarlier() {
    setPaging(true);
    setFailure('');
    try {
      const add = await loadEarlier();
      fromBottom.current = transcript.current.scrollHeight - transcript.current.scrollTop;
      add();
    } catch (error) {
      setFailure(error.message);
    } finally {
      setPaging(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    if (sending || !text.trim() || !thread.active || !configured) return;
    pending.current ??= {
      botId, contactId: thread.contactId, message: text,
      requestId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    };
    setSending(true);
    setFailure('');
    try {
      const { message } = await requestWorkspace(`${path}/${thread.id}`, 'POST', pending.current);
      pending.current = null;
      if (message.status !== 'Failed') setText('');
    } catch (error) {
      setFailure(error.message);
    } finally {
      setSending(false);
      refresh();
    }
  }

  return <>
    <header className="flex items-center gap-3 border-b border-line p-4">
      <button type="button" className="toolbar-button lg:hidden!" aria-label={t('Conversations')} onClick={back}>
        <ArrowLeft size={18} />
      </button>
      <Person thread={thread} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h2 className="truncate font-semibold">{thread.name}</h2><StatusBadge label={PEOPLE[thread.who].label} variant={PEOPLE[thread.who].variant} />
        </div>
        <p className="truncate text-xs text-muted">{[
          thread.who === 'staff' ? t(thread.role) : thread.company, position(thread, t), thread.agent && t`Agent: ${thread.agent}`,
        ].filter(Boolean).join(' · ') || (thread.username ? `@${thread.username}` : t('Telegram'))}</p>
        <p className="text-xs text-muted">{t`Started ${formatDateTime(thread.startedAt)}`}{thread.endedAt && <> · {t`Ended ${formatDateTime(thread.endedAt)}`}</>}</p>
      </div>
      <button type="button" onClick={() => setDetails(!details)} aria-expanded={details} aria-controls={detailsId}
        className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand-text hover:bg-brand-softer">
        <span className="max-sm:sr-only">{t('Details')}</span><ChevronDown size={15} aria-hidden="true" className={`transition-transform ${details ? 'rotate-180' : ''}`} />
      </button>
    </header>
    <div id={detailsId} hidden={!details}><Details thread={thread} /></div>
    {!thread.contactId && thread.who !== 'staff' && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-warning-soft px-4 py-2.5 text-sm text-warning">
      <p className="min-w-0 flex-1 basis-60">{t('Not linked to a client contact yet, so only Managers and Administrators see this conversation.')}</p>
      {permissions.contactsManage && <TelegramSubscribersButton chatId={thread.id} />}
    </div>}
    <div ref={transcript} role="log" aria-label={t('Telegram')} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-canvas p-4">
      {!messages.length && <p className="text-center text-sm text-muted">{t('Write to this Telegram subscriber.')}</p>}
      {nextBefore && <div className="text-center"><SecondaryButton disabled={paging} onClick={showEarlier}>
        {t(paging ? 'Loading messages…' : 'Load earlier messages')}</SecondaryButton></div>}
      {messages.map((message, index) => {
        const day = timestampKey(message.at);
        return <Fragment key={message.id}>
          {day !== timestampKey(messages[index - 1]?.at) && <p className="text-center text-xs font-semibold text-muted">{formatDate(day, true, dateLabel(day))}</p>}
          {MARKS[message.kind] ? <Mark message={message} /> : <Entry message={message} name={thread.name} />}
        </Fragment>;
      })}
    </div>
    {failure && <p role="alert" className="px-4 pt-2 text-sm text-danger">{t(failure)}</p>}
    {thread.active && configured ? <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={send}>
      <textarea aria-label={t('Message')} rows={2} maxLength={4000} disabled={sending} value={text}
        placeholder={t('Write to this Telegram subscriber.')}
        onChange={(event) => { pending.current = null; setText(event.target.value); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form.requestSubmit();
          }
        }}
        className="min-w-0 flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm" />
      <PrimaryButton type="submit" disabled={sending || !text.trim()}><Send size={16} />{t('Send')}</PrimaryButton>
    </form> : <p className="p-4 text-sm">{t(thread.active ? 'The Telegram bot is not configured. Ask an administrator to update Telegram settings.' : 'This Telegram chat is inactive.')}</p>}
  </>;
}

export default function TelegramChat({ tabs }) {
  const { t, formatDate, formatDateTime } = useLanguage();
  const { activeUser, telegramUnread, refresh: refreshWorkspace } = useCrm();
  const [params, setParams] = useSearchParams();
  // The address names the open conversation, so a notification can link to it.
  const selected = /^[0-9]+$/.test(params.get('chat') || '') ? params.get('chat') : '';
  const setSelected = (id) => {
    const next = withoutParams('chat');
    if (id) next.set('chat', id);
    setParams(next, { replace: true });
  };
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  const leave = useEffectEvent(() => setSelected(''));

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        // What is on screen counts as read. A tab in the background is not being read.
        const result = await requestWorkspace(selected ? `${path}/${selected}${document.hidden ? '' : '?reading=1'}` : path, 'GET', undefined, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setData((shown) => {
          const contact = (answer) => answer.threads.find((item) => item.id === selected)?.contactId;
          const known = new Set(shown?.messages.map((message) => message.id));
          // Keep earlier messages that were loaded, as long as this answer continues the same conversation.
          return shown?.selected === selected && contact(shown) === contact(result) && result.messages.some((message) => known.has(message.id))
            ? { ...result, selected, messages: mergeMessages(shown.messages, result.messages), nextBefore: shown.nextBefore }
            : { ...result, selected };
        });
        setError('');
      } catch (failure) {
        if (controller.signal.aborted) return;
        setError(failure.message);
        if ([401, 403, 404].includes(failure.status)) {
          setData(null);
          leave();
        }
      }
      timer = setTimeout(poll, document.hidden ? 15000 : 3500);
    }
    poll();
    return () => { clearTimeout(timer); controller.abort(); };
  }, [selected, revision]);

  // The bell drops this conversation as soon as it is open.
  const inBell = Boolean(data) && data.selected === selected && telegramUnread.some((item) => item.id === selected);
  useEffect(() => { if (inBell && !document.hidden) refreshWorkspace(); }, [inBell, refreshWorkspace]);

  // Resolves to the function that shows them, so the conversation can note its position first.
  async function loadEarlier() {
    const { messages, nextBefore } = await requestWorkspace(`${path}/${selected}?before=${encodeURIComponent(data.nextBefore)}`);
    return () => setData((shown) => (shown?.selected === selected
      ? { ...shown, messages: mergeMessages(messages, shown.messages), nextBefore } : shown));
  }

  const preview = (item) => {
    const { label } = MARKS[item.lastKind] || ATTACHMENTS[item.lastKind] || {};
    // Who wrote it, unless it was the person themselves.
    const sender = !item.lastIncoming && item.lastSender && (item.lastSender === activeUser.name ? t('You') : item.lastSender);
    return [sender, label && t(label), item.last].filter(Boolean).join(': ') || t('No messages yet');
  };
  const about = (item) => (item.who === 'staff' ? t(item.role)
    : [item.company, position(item, t)].filter(Boolean).join(' · ') || (item.username && `@${item.username}`));
  const when = (item) => {
    const day = timestampKey(item.lastAt);
    return day === todayKey() ? formatDateTime(item.lastAt, { today: true }) : formatDate(day, false, dateLabel(day));
  };
  const threads = data?.threads || [];
  const current = data?.selected === selected && threads.find((item) => item.id === selected);
  const list = useListFilters(telegramFilters(threads));
  const filtered = threads.filter((item) => list.matches(item, [
    item.name, item.company, item.username, item.telegramName, item.phone, item.email, item.agent,
  ]));
  return <div className="flex min-h-96 flex-col" style={{ height: 'calc(100dvh - 70px - var(--tg-tabbar-height, 0px))' }}>
    <div className="chat-toolbar flex flex-wrap items-center justify-between gap-2 border-b p-2.5">
      {tabs}
      {data && <span className="text-xs text-muted">{data.bot && '@' + data.bot + ' · '}{t(data.listening ? 'Listening' : 'Telegram bot offline')}</span>}
    </div>
    {error && <p role="alert" className="p-2 text-sm text-danger">{t(error)} <button type="button" onClick={refresh}>{t('Retry')}</button></p>}
    <div className="flex min-h-0 flex-1 bg-surface">
      <section className={`min-h-0 w-full flex-col border-line lg:flex lg:w-96 lg:shrink-0 lg:border-r ${selected ? 'hidden' : 'flex'}`}>
        {threads.length > 1 && <FilterBar list={list} placeholder="Search by name, company or phone" searchClassName="w-full" className="flex-row! flex-wrap items-center px-3!"
          summary={t`${filtered.length} results`} />}
        <div className="overflow-y-auto p-2">
          {!filtered.length && <p className="p-3 text-sm text-muted">{t(!data ? 'Loading messages…' : list.active ? 'No matching records.' : 'No Telegram conversations yet. Ask the user to press Start in the bot.')}</p>}
          {filtered.map((item) => <div className="flex" key={item.id}>
            <button type="button" onClick={() => setSelected(item.id)} aria-pressed={selected === item.id}
              className="flex min-w-0 flex-1 items-start gap-3 rounded-lg p-3 text-left text-sm hover:bg-brand-softer aria-pressed:bg-brand-softer">
              <Person thread={item} />
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">{item.name}</span>
                  {item.lastAt && <span className="shrink-0 text-xs text-muted">{when(item)}</span>}
                </span>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <StatusBadge label={PEOPLE[item.who].label} variant={PEOPLE[item.who].variant} className="shrink-0" />
                  <span className="min-w-0 truncate">{about(item)}</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <span className="min-w-0 flex-1 truncate">{preview(item)}</span>
                  {item.unread > 0 && item.id !== selected && <span className="shrink-0 rounded-full bg-danger-solid px-2 text-[11px] font-bold leading-5 text-white" aria-label={t`${item.unread} new messages`}>{item.unread}</span>}
                </span>
              </span>
            </button>
          </div>)}
        </div>
      </section>
      <section className={`min-w-0 flex-1 flex-col lg:flex ${selected ? 'flex' : 'hidden'}`}>
        {current ? <Conversation key={`${data.botId}-${selected}-${current.contactId}`} thread={current} messages={data.messages} nextBefore={data.nextBefore} loadEarlier={loadEarlier}
          configured={data.configured} botId={data.botId} refresh={refresh} back={() => setSelected('')} />
          : <p className="m-auto p-4 text-sm text-muted">{t(selected ? 'Loading messages…' : 'Select a Telegram conversation.')}</p>}
      </section>
    </div>
  </div>;
}
