import { useRef, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { useLanguage, useLanguageReady } from '../locales/language';
import { useWorkspaceData } from './useWorkspaceData';
import { requestWorkspace } from './workspaceApi';
import { consultationMessage, newRequestId } from './consultationMessages';

// One consultation's update for the person who booked: channel, language, text and the send.
// The text follows the ready-made message until staff edit it; a new status, date or language
// writes it again. Each send carries a request ID, so asking again after a lost answer returns
// the first result instead of sending twice.
export function useConsultationUpdate(reservation, kind, appointmentDate) {
  const { language: workspaceLanguage } = useLanguage();
  const { activeUser, refresh } = useCrm();
  const path = `/reservations/${encodeURIComponent(reservation.id)}/messages`;
  const options = useWorkspaceData(path);
  const channels = options.data?.options?.channels ?? null;
  const [chosenChannel, setChannel] = useState(null);
  const channel = chosenChannel ?? (channels?.Telegram?.ready ? 'Telegram' : 'Email');
  const config = channels?.[channel] ?? null;
  const ready = Boolean(config?.ready);
  const [wanted, setWanted] = useState(true);
  const [language, setLanguage] = useState(reservation.language || workspaceLanguage);
  const wordsReady = useLanguageReady(language);
  const dated = kind === 'Scheduled' || kind === 'Rescheduled';
  const templateKey = [kind, dated ? appointmentDate : '', language].join('|');
  const template = kind
    ? consultationMessage({ kind, reservation, appointmentDate, language, staffName: activeUser?.name ?? '' })
    : { subject: '', message: '' };
  const [draft, setDraft] = useState(null);
  const edited = draft?.key === templateKey;
  const subject = edited ? draft.subject : template.subject;
  const message = edited ? draft.message : template.message;
  const [delivery, setDelivery] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const requestId = useRef(newRequestId());
  const pending = useRef(false);
  const sent = delivery?.status === 'Sent';
  const uncertain = delivery?.status === 'Sending' || delivery?.status === 'Unknown';
  // A message to write from scratch is not ready until staff have written something.
  const textOk = wordsReady && Boolean(message.trim() && (channel !== 'Email' || subject.trim()) && (kind !== 'Message' || edited));

  function edit(field, value) {
    setDraft({ key: templateKey, subject, message, [field]: value });
  }

  function receive(result) {
    setDelivery(result);
    setError(result.status === 'Sent' ? '' : result.error || '');
    // Only a definite refusal gets a fresh request, so an explicit retry can send again.
    if (result.status === 'Failed') requestId.current = newRequestId();
    if (result.status !== 'Sent') options.reload();
    return result;
  }

  async function send() {
    if (pending.current || !kind || !ready || !textOk || sent || uncertain) return null;
    pending.current = true;
    setSending(true);
    setError('');
    try {
      const result = await requestWorkspace(path, 'POST', {
        requestId: requestId.current, channel, subject: channel === 'Email' ? subject : '', message,
      });
      return receive(result.message);
    } catch (failure) {
      if (failure.status === 401) refresh();
      if (!failure.status || failure.status >= 500) {
        setDelivery({ status: 'Sending' });
        setError('The send result is not available yet. Check its status before retrying.');
      } else setError(failure.message);
      return null;
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  async function checkStatus() {
    if (pending.current) return null;
    pending.current = true;
    setSending(true);
    try {
      const result = await requestWorkspace(`${path}/${encodeURIComponent(requestId.current)}`);
      return receive(result.message);
    } catch (failure) {
      if (failure.status === 401) refresh();
      if (failure.status === 404) {
        // Never recorded, so nothing went out: the same request can be sent.
        setDelivery(null);
        setError('This send has not been recorded. You can try again.');
      } else setError(failure.message);
      return null;
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return {
    options, channels, channel, setChannel, config, ready, wanted, setWanted, language, setLanguage,
    subject, message, edit, edited, delivery, error, sending, sent, uncertain, textOk,
    locked: sending || uncertain || sent,
    willSend: Boolean(kind && wanted && ready && !sent && !uncertain),
    send, checkStatus,
  };
}
