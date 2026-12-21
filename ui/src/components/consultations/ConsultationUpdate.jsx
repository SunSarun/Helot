import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router';
import { Copy, Mail, MessageSquareText, Send } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { languages, useLanguage } from '../../locales/language';
import { requestWorkspace } from '../../lib/workspaceApi';
import { mailtoLink, smsLink } from '../../lib/consultationMessages';
import { SecondaryButton, StatusBadge } from '../ui/Primitives';

const ICONS = { Email: Mail, Telegram: Send };
const HINTS = {
  Contacted: 'Ready-made message: you will contact them to agree on a date.',
  Scheduled: 'Ready-made message with the consultation date.',
  Rescheduled: 'Ready-made message with the new date.',
  Converted: 'Ready-made welcome message.',
  Closed: 'Ready-made message saying the request is closed.',
  Message: 'Write your message below.',
};
const STATUS_LABELS = { Sent: 'Sent', Failed: 'Not sent', Unknown: 'Not confirmed', Sending: 'Not confirmed' };
const STATUS_VARIANTS = { Sent: 'Sent', Failed: 'Missing', Unknown: 'Pending', Sending: 'Pending' };
const chip = 'inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#E4E0EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4E465C] hover:bg-[#F8F7FA]';

// "Let the client know": the update that goes with a save, or a message written from scratch.
// `update` comes from useConsultationUpdate; the window's own button saves and sends.
export function ConsultationUpdate({ update, reservation, kind, onSent }) {
  const id = useId();
  const { t } = useLanguage();
  const { activeRole, notify, refresh } = useCrm();
  const messageField = useRef(null);
  const placed = useRef(false);
  const { options, channels, channel, config, ready, wanted, locked } = update;
  const invite = options.data?.options?.canInvite;
  const open = wanted || !ready;

  useEffect(() => {
    // A message written from scratch starts on the empty line after the greeting, once.
    if (kind !== 'Message') {
      placed.current = false;
      return;
    }
    const field = messageField.current;
    if (placed.current || !field) return;
    placed.current = true;
    const at = field.value.indexOf('\n\n') + 2;
    field.focus();
    field.setSelectionRange(at, at);
  }, [kind, channels]);

  async function copy(text, done, prompt) {
    try {
      await navigator.clipboard.writeText(text);
      notify(done);
    } catch {
      window.prompt(t(prompt), text);
    }
  }

  async function copyTelegramLink() {
    try {
      const { invite: link } = await requestWorkspace(`/reservations/${encodeURIComponent(reservation.id)}/telegram-link`, 'POST', {});
      await copy(link.link, t`Telegram link copied. When ${reservation.fullName} opens it and presses Start, updates can go to them on Telegram.`,
        'Copy this Telegram link and send it to the client.');
    } catch (failure) {
      if (failure.status === 401) refresh();
      notify(failure.message, 'error');
    }
  }

  async function checkStatus() {
    const result = await update.checkStatus();
    if (result?.status === 'Sent') onSent(result);
  }

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-3 rounded-xl border border-[#E4E0EC] bg-[#FAF9FC] p-4">
      <div>
        <h3 id={`${id}-title`} className="text-sm font-bold text-[#1E1926]">{t('Let the client know')}</h3>
        <p className="mt-0.5 text-xs text-[#766E84]">{t(HINTS[kind])}</p>
      </div>
      {options.loading && !channels && <p role="status" className="text-sm text-[#766E84]">{t('Checking sending options…')}</p>}
      {options.error && (
        <p role="alert" className="text-sm text-[#A42843]">
          {t(options.error.message)} <button type="button" onClick={options.reload} className="font-semibold underline">{t('Retry')}</button>
        </p>
      )}
      {channels && (
        <>
          <label className="flex items-start gap-2.5 text-sm font-semibold text-[#1E1926]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#401457]" checked={wanted && ready} disabled={!ready || locked} onChange={(event) => update.setWanted(event.target.checked)} />
            <span className="min-w-0 break-words">{t`Send this update to ${reservation.fullName}`}</span>
          </label>
          {open && (
            <div className="space-y-3">
              <fieldset disabled={locked}>
                <legend className="text-xs font-semibold text-[#4E465C]">{t('Send by')}</legend>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  {['Email', 'Telegram'].map((name) => {
                    const Icon = ICONS[name];
                    const item = channels[name];
                    return (
                      <div key={name} className={`rounded-xl border bg-white p-3 ${channel === name ? 'border-[#401457]' : 'border-[#E4E0EC]'}`}>
                        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                          <input type="radio" name={`${id}-channel`} className="mt-1 accent-[#401457]" checked={channel === name} onChange={() => update.setChannel(name)} />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 font-semibold text-[#1E1926]"><Icon size={14} aria-hidden="true" />{t(name)}</span>
                            <span className="block break-all text-xs text-[#766E84]">{name === 'Telegram' && !item.linked ? t('Not connected yet') : item.recipient}</span>
                          </span>
                        </label>
                        {name === 'Telegram' && invite && (
                          <button type="button" onClick={copyTelegramLink} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#401457] hover:underline">
                            <Copy size={13} aria-hidden="true" />{t('Copy Telegram link')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
              {!ready && config && (
                <div role="status" className="rounded-xl bg-[#FDF2DC] p-3 text-sm text-[#9A6314]">
                  <p>{t(config.reason)}</p>
                  {config.settings && activeRole.permissions.userAdmin && (
                    <Link to={channel === 'Email' ? '/settings#mail' : '/settings#campaign-connections'} className="mt-1.5 inline-block font-semibold underline">{t('Sending settings')}</Link>
                  )}
                </div>
              )}
              <label className="auth-field">
                {t('Language')}
                <select value={update.language} onChange={(event) => update.setLanguage(event.target.value)} disabled={locked}>
                  {languages.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
                </select>
              </label>
              {channel === 'Email' && (
                <label className="auth-field">
                  {t('Subject')}
                  <input value={update.subject} onChange={(event) => update.edit('subject', event.target.value)} maxLength={160} disabled={locked} />
                </label>
              )}
              <label className="auth-field">
                {t('Message')}
                <textarea ref={messageField} value={update.message} onChange={(event) => update.edit('message', event.target.value)}
                  rows={8} maxLength={channel === 'Telegram' ? 4000 : 10000} disabled={locked} />
              </label>
              {update.delivery?.status === 'Sending' && <p role="status" className="text-sm text-[#766E84]">{t('This message is still being processed. Check its status shortly.')}</p>}
              {update.error && <p role="alert" className="text-sm text-[#A42843]">{t(update.error)}</p>}
              {update.uncertain && <SecondaryButton disabled={update.sending} onClick={checkStatus}>{t('Check send status')}</SecondaryButton>}
              <div className="flex flex-wrap items-center gap-2 border-t border-[#ECE9F1] pt-3">
                <span className="text-xs font-semibold text-[#766E84]">{t(ready ? 'Or send it yourself:' : 'Send it yourself:')}</span>
                <a className={chip} href={mailtoLink(reservation.email, update.subject, update.message)}><Mail size={13} aria-hidden="true" />{t('Open in email app')}</a>
                <a className={chip} href={smsLink(reservation.phoneNumber, update.message)}><MessageSquareText size={13} aria-hidden="true" />{t('Open in SMS app')}</a>
                <button type="button" className={chip} onClick={() => copy(update.message, 'Message copied.', 'Copy this message and send it to the client.')}>
                  <Copy size={13} aria-hidden="true" />{t('Copy message')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// Updates already sent to the person, newest first, with who sent them and the result.
export function SentUpdates({ messages }) {
  const id = useId();
  const { t, language } = useLanguage();
  if (!messages?.length) return null;
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' });
  return (
    <section aria-labelledby={`${id}-title`} className="border-t border-[#ECE9F1] pt-4">
      <h3 id={`${id}-title`} className="text-sm font-bold text-[#1E1926]">{t('Updates sent')}</h3>
      <ul className="mt-2 divide-y divide-[#F1EFF5] rounded-xl border border-[#ECE9F1]">
        {messages.map((item) => {
          const Icon = ICONS[item.channel];
          return (
            <li key={item.id} className="p-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Icon size={14} className="shrink-0 text-[#766E84]" aria-hidden="true" />
                <span className="font-semibold text-[#1E1926]">{t(item.channel)}</span>
                <span className="min-w-0 break-all text-[#5A5268]">{item.recipient}</span>
                <StatusBadge className="ml-auto" label={STATUS_LABELS[item.status]} variant={STATUS_VARIANTS[item.status]} />
              </div>
              <p className="mt-1 text-xs text-[#766E84]">{time.format(new Date(item.createdAt))} · {item.sentBy}</p>
              {item.status !== 'Sent' && item.error && <p className="mt-1 text-xs text-[#A42843]">{t(item.error)}</p>}
              <details className="mt-1.5">
                <summary className="cursor-pointer text-xs font-semibold text-[#401457]">{t('Show message')}</summary>
                {item.subject && <p className="mt-2 break-words font-semibold text-[#1E1926]">{item.subject}</p>}
                <p className="mt-1 whitespace-pre-wrap break-words text-[#4E465C]">{item.message}</p>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
