import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Send } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { Modal, PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const field = 'mt-1.5 w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3.5 py-2.5 text-sm font-normal text-[#1E1926] disabled:opacity-60';
const newRequest = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function ContactMessageComposer({ contact, channel, onBack, onClose }) {
  const formId = useId();
  const { t } = useLanguage();
  const { activeRole, refresh } = useCrm();
  const path = `/contacts/${encodeURIComponent(contact.id)}/messages`;
  const options = useWorkspaceData(path);
  const config = options.data?.options?.channels?.[channel];
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [delivery, setDelivery] = useState(null);
  const requestId = useRef(newRequest());
  const pending = useRef(false);
  const sent = delivery?.status === 'Sent';
  const uncertain = delivery?.status === 'Sending' || delivery?.status === 'Unknown';
  const locked = sending || uncertain;

  function receive(result) {
    setDelivery((previous) => previous?.status === 'Sent' ? previous : result);
    setError(result.error || '');
    if (result.status === 'Failed') {
      // Only a definite refusal gets a fresh request on an explicit retry.
      requestId.current = newRequest();
      options.reload();
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (pending.current || !config?.ready || locked || sent || !message.trim() || (channel === 'Email' && !subject.trim())) return;
    pending.current = true;
    setSending(true);
    setError('');
    try {
      const result = await requestWorkspace(path, 'POST', { requestId: requestId.current, channel, subject, message });
      receive(result.message);
    } catch (failure) {
      if (failure.status === 401) refresh();
      if (!failure.status || failure.status >= 500) {
        setDelivery({ status: 'Sending' });
        setError('The send result is not available yet. Check its status before retrying.');
      } else setError(failure.message);
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  async function checkStatus() {
    if (pending.current) return;
    pending.current = true;
    setSending(true);
    try {
      const result = await requestWorkspace(`${path}/${encodeURIComponent(requestId.current)}`);
      receive(result.message);
    } catch (failure) {
      if (failure.status === 401) refresh();
      if (failure.status === 404) {
        setDelivery(null);
        setError('This send has not been recorded. You can try again.');
      } else setError(failure.message);
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  function startAnother() {
    requestId.current = newRequest();
    setSubject('');
    setMessage('');
    setDelivery(null);
    setError('');
    options.reload();
  }

  return <Modal open onClose={() => { if (!pending.current) onClose(); }} title={t(channel === 'Email' ? 'Send email' : 'Send Telegram message')} subtitle={`${contact.name} · ${contact.clientName}`}>
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-xl border border-[#ECE9F1] bg-[#FAF9FC] p-3 text-sm">
        <p className="text-[#766E84]">{t('To')} <span className="break-words font-semibold text-[#1E1926]">{config?.recipient || (channel === 'Email' ? contact.email : contact.name)}</span></p>
        {channel === 'Email' && config?.sender && <p className="mt-1 text-xs text-[#766E84]">{t('From')} {config.sender}</p>}
        <p className="mt-2 text-xs text-[#766E84]">{t(channel === 'Email' ? 'Sends through the configured email server.' : 'Sends through the Telegram bot to this contact’s active subscription.')}</p>
      </div>
      {options.loading && <p role="status" className="text-sm text-[#766E84]">{t('Checking sending options…')}</p>}
      {options.error && <p role="alert" className="text-sm text-[#A42843]">{t(options.error.message)} <button type="button" onClick={options.reload} className="underline">{t('Retry')}</button></p>}
      {config && !config.ready && !sent && <div role="status" className="rounded-xl bg-[#FDF2DC] p-3 text-sm text-[#9A6314]">
        <p>{t(config.reason)}</p>
        {activeRole.permissions.userAdmin && <Link to={channel === 'Email' ? '/settings#mail' : '/settings#campaign-connections'} className="mt-2 inline-block font-semibold underline">{t('Sending settings')}</Link>}
      </div>}
      {sent ? <div role="status" className="space-y-3 rounded-xl bg-[#E6F4EC] p-4 text-sm text-[#1E6F43]">
        <p className="font-bold">{t('Message sent.')}</p>
        <p>{t(channel === 'Email' ? 'The email server accepted your message.' : 'Telegram accepted your message.')}</p>
        <SecondaryButton onClick={startAnother}>{t('Write another message')}</SecondaryButton>
      </div> : <>
        {channel === 'Email' && <div><label htmlFor={`${formId}-subject`} className="block text-xs font-semibold text-[#4E465C]">{t('Subject')}</label><input id={`${formId}-subject`} autoFocus required maxLength={160} disabled={locked} value={subject} onChange={(e) => setSubject(e.target.value)} className={field} /></div>}
        <div><label htmlFor={`${formId}-message`} className="block text-xs font-semibold text-[#4E465C]">{t('Message')}</label><textarea id={`${formId}-message`} autoFocus={channel !== 'Email'} required rows={6} maxLength={channel === 'Telegram' ? 4000 : 10000} disabled={locked} value={message} onChange={(e) => setMessage(e.target.value)} className={field} /></div>
        {delivery?.status === 'Sending' && <p role="status" className="text-sm text-[#766E84]">{t('This message is still being processed. Check its status shortly.')}</p>}
        {error && <p role="alert" className="text-sm text-[#A42843]">{t(error)}</p>}
        {uncertain && <div className="flex flex-wrap gap-2"><SecondaryButton disabled={sending} onClick={checkStatus}>{t('Check send status')}</SecondaryButton>{delivery.status === 'Unknown' && <SecondaryButton disabled={sending} onClick={startAnother}>{t('Write another message')}</SecondaryButton>}</div>}
      </>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-[#ECE9F1] pt-4">
        <SecondaryButton disabled={sending} onClick={onBack}>{t('Back to channels')}</SecondaryButton>
        {sent ? <PrimaryButton onClick={onClose}>{t('Done')}</PrimaryButton> : !uncertain && <PrimaryButton type="submit" disabled={sending || options.loading || !config?.ready || !message.trim() || (channel === 'Email' && !subject.trim())}><Send size={15} aria-hidden="true" />{t(sending ? 'Sending…' : 'Send message')}</PrimaryButton>}
      </div>
    </form>
  </Modal>;
}
