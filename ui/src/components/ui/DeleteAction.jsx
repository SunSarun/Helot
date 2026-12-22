import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { Modal, SecondaryButton } from './Primitives';

const OUTLINE = 'inline-flex items-center justify-center gap-2 rounded-lg border border-danger-line bg-surface text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';
const DANGER = 'inline-flex items-center justify-center gap-2 rounded-lg bg-danger-solid px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-danger-solid-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';

// Deletion only marks a record deleted, so the confirmation says the data is kept.
// `inline` confirms in place (inside an edit dialog); otherwise a small dialog asks first.
// `onDelete` resolves truthy on success; a thrown error is shown in the confirmation.
// With `open` the dialog is opened from elsewhere (a row's menu) and draws no button of its own; `onClose` closes it.
export default function DeleteAction({ name, onDelete, inline = false, compact = false, message, className = '', open, onClose }) {
  const { t } = useLanguage();
  const [confirmingHere, setConfirmingHere] = useState(false);
  const controlled = open !== undefined;
  const confirming = controlled ? open : confirmingHere;
  const setConfirming = (value) => (controlled ? !value && onClose?.() : setConfirmingHere(value));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const explanation = message ?? t('It will no longer appear anywhere in the workspace. The data stays in the database.');

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (await onDelete()) setConfirming(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const trigger = (
    <button type="button" onClick={() => { setConfirming(true); setError(''); }} aria-label={t`Delete ${name}`}
      title={compact ? t('Delete') : undefined}
      className={`${OUTLINE} ${compact ? 'h-8 w-8 shrink-0' : 'px-3.5 py-2.5'} ${className}`}>
      <Trash2 size={compact ? 14 : 15} aria-hidden="true" />{!compact && t('Delete')}
    </button>
  );
  const actions = (
    <div className="flex flex-wrap justify-end gap-2">
      <SecondaryButton onClick={() => setConfirming(false)} disabled={busy}>{t('Cancel')}</SecondaryButton>
      <button type="button" onClick={confirm} disabled={busy} className={DANGER}>
        <Trash2 size={15} aria-hidden="true" />{busy ? t('Deleting...') : t('Delete')}
      </button>
    </div>
  );
  const failure = error && <p role="alert" className="text-sm text-danger">{t(error)}</p>;

  if (inline) {
    if (!confirming) return trigger;
    return (
      <div role="group" aria-label={t`Delete ${name}`} className="w-full space-y-2 rounded-lg border border-danger-line bg-danger-soft p-3">
        <p className="text-sm font-semibold text-danger">{t`Delete ${name}?`}</p>
        <p className="text-sm text-muted">{explanation}</p>
        {failure}
        {actions}
      </div>
    );
  }
  return (
    <>
      {!controlled && trigger}
      <Modal open={confirming} onClose={() => !busy && setConfirming(false)} title={t`Delete ${name}?`} maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-muted">{explanation}</p>
          {failure}
          {actions}
        </div>
      </Modal>
    </>
  );
}
