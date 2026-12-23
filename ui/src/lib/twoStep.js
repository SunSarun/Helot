import { useState } from 'react';
import { useLanguage } from '../locales/language';

// The alert to set it up (components/layout/TwoStepAlert.jsx) stays closed for the rest of the day, for that account
// in that browser. Not until the next sign-in: the Telegram app signs people in every time it opens.
const ALERT_KEY = 'helot-two-step-alert';
const accountToday = (userId) => `${userId} ${new Date().toDateString()}`;
export function twoStepAlertClosed(userId) {
  try { return localStorage.getItem(ALERT_KEY) === accountToday(userId); } catch { return false; }
}
export function closeTwoStepAlert(userId) {
  try { localStorage.setItem(ALERT_KEY, accountToday(userId)); } catch { /* Storage off: closed until the page loads again. */ }
}

// Why something was refused, in the reader's language. After too many wrong codes the answer says how long to wait.
function reason(t, failure) {
  if (failure instanceof TypeError) return t('The workspace is unavailable. Try again shortly.');
  const minutes = failure.answer?.minutes;
  return minutes ? t`Too many wrong codes. Try again in ${minutes} minutes, or use a recovery code.` : t(failure.message);
}

// A form around a code (components/auth/Authenticator.jsx): `send(fields)` once at a time. A refused code is
// selected, so typing the next one replaces it.
export function useCodeForm(send) {
  const { t } = useLanguage();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setPending(true);
    setFailure(null);
    try {
      await send(Object.fromEntries(new FormData(form)));
    } catch (error) {
      setFailure(error);
      form.elements.code?.focus();
      form.elements.code?.select();
    } finally {
      setPending(false);
    }
  }

  return { pending, submit, error: failure && reason(t, failure), clearError: () => setFailure(null) };
}
