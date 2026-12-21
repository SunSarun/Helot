import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';
import { PrimaryButton, SearchInput } from '../components/ui/Primitives';

const path = '/telegram-chat';

function Conversation({ thread, messages, botId, configured, back, refresh }) {
  const { t, language } = useLanguage();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const pending = useRef(null);
  const transcript = useRef(null);
  const latest = messages.at(-1)?.id;
  const dates = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });

  useEffect(() => {
    const box = transcript.current;
    box.scrollTop = box.scrollHeight;
  }, [latest]);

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
    <header className="flex items-center gap-3 border-b border-[#ECE9F1] p-4">
      <button type="button" className="toolbar-button lg:hidden!" aria-label={t('Conversations')} onClick={back}>
        <ArrowLeft size={18} />
      </button>
      <div className="min-w-0">
        <h2 className="truncate font-bold">{thread.name}</h2>
        <p className="truncate text-xs text-[#665D74]">{[thread.company, thread.username && '@' + thread.username].filter(Boolean).join(' · ') || 'Telegram'}</p>
      </div>
    </header>
    <div ref={transcript} role="log" aria-label={t('Telegram')} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F8F7FA] p-4">
      {!messages.length && <p className="text-center text-sm text-[#665D74]">{t('Write to this Telegram subscriber.')}</p>}
      {messages.map((message) => {
        const incoming = message.status === 'Received';
        return <article key={message.id} className={`w-fit max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${incoming ? 'bg-white' : 'ml-auto bg-plum-100'}`}>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p>
          <p className="mt-1 text-xs text-[#665D74]">{message.sender || thread.name} · {dates.format(new Date(message.at))}
            {!incoming && <> · {t(message.status)}</>}
          </p>
          {message.error && <p className="text-xs text-[#A42843]">{t(message.error)}</p>}
        </article>;
      })}
    </div>
    {failure && <p role="alert" className="px-4 pt-2 text-sm text-[#A42843]">{t(failure)}</p>}
    {thread.active && configured ? <form className="flex items-end gap-2 border-t border-[#ECE9F1] p-3" onSubmit={send}>
      <textarea aria-label={t('Message')} rows={2} maxLength={4000} disabled={sending} value={text}
        placeholder={t('Write to this Telegram subscriber.')}
        onChange={(event) => { pending.current = null; setText(event.target.value); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form.requestSubmit();
          }
        }}
        className="min-w-0 flex-1 resize-none rounded-xl border border-[#ECE9F1] bg-white px-3 py-2 text-sm" />
      <PrimaryButton type="submit" disabled={sending || !text.trim()}><Send size={16} />{t('Send')}</PrimaryButton>
    </form> : <p className="p-4 text-sm">{t(thread.active ? 'The Telegram bot is not configured. Ask an administrator to update Telegram settings.' : 'This Telegram chat is inactive.')}</p>}
  </>;
}

export default function TelegramChat({ tabs }) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const result = await requestWorkspace(selected ? `${path}/${selected}` : path, 'GET', undefined, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setData({ ...result, selected });
        setError('');
      } catch (failure) {
        if (controller.signal.aborted) return;
        setError(failure.message);
        if ([401, 403, 404].includes(failure.status)) {
          setData(null);
          setSelected('');
        }
      }
      timer = setTimeout(poll, document.hidden ? 15000 : 3500);
    }
    poll();
    return () => { clearTimeout(timer); controller.abort(); };
  }, [selected, revision]);

  const threads = data?.threads || [];
  const current = data?.selected === selected && threads.find((item) => item.id === selected);
  const needle = search.trim().toLowerCase();
  const filtered = threads.filter((item) => [item.name, item.company, item.username].some((value) => value.toLowerCase().includes(needle)));
  return <div className="flex min-h-96 flex-col" style={{ height: 'calc(100dvh - 70px - var(--tg-tabbar-height, 0px))' }}>
    <div className="chat-toolbar flex flex-wrap items-center justify-between gap-2 border-b p-2.5">
      {tabs}
      {data && <span className="text-xs text-[#665D74]">{data.bot && '@' + data.bot + ' · '}{t(data.listening ? 'Listening' : 'Telegram bot offline')}</span>}
    </div>
    {error && <p role="alert" className="p-2 text-sm text-[#A42843]">{t(error)} <button type="button" onClick={refresh}>{t('Retry')}</button></p>}
    <div className="flex min-h-0 flex-1 bg-white">
      <section className={`min-h-0 w-full flex-col border-[#ECE9F1] lg:flex lg:w-80 lg:border-r ${selected ? 'hidden' : 'flex'}`}>
        <SearchInput className="m-3" value={search} onChange={setSearch} placeholder="Search by name" />
        <div className="overflow-y-auto px-2 pb-2">
          {!filtered.length && <p className="p-3 text-sm text-[#665D74]">{t(!data ? 'Loading messages…' : needle ? 'No matching records.' : 'No Telegram conversations yet. Ask the user to press Start in the bot.')}</p>}
          {filtered.map((item) => <div className="flex items-center gap-1" key={item.id}>
            <button type="button" onClick={() => setSelected(item.id)} aria-pressed={selected === item.id}
              className="block min-w-0 flex-1 rounded-lg p-3 text-left text-sm hover:bg-plum-50 aria-pressed:bg-plum-100">
              <span className="block truncate font-semibold">{item.name}{item.username && ' · @' + item.username}</span>
              {item.company && <span className="block truncate text-xs text-[#665D74]">{item.company}</span>}
              <span className="block truncate text-xs text-[#665D74]">{item.active ? item.last || t('Telegram') : t('Stopped')}</span>
            </button>
          </div>)}
        </div>
      </section>
      <section className={`min-w-0 flex-1 flex-col lg:flex ${selected ? 'flex' : 'hidden'}`}>
        {current ? <Conversation key={`${data.botId}-${selected}-${current.contactId}`} thread={current} messages={data.messages}
          configured={data.configured} botId={data.botId} refresh={refresh} back={() => setSelected('')} />
          : <p className="m-auto p-4 text-sm text-[#665D74]">{t(selected ? 'Loading messages…' : 'Select a Telegram conversation.')}</p>}
      </section>
    </div>
  </div>;
}
