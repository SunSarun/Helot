import { useState } from 'react';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';
import { useCrm } from '../context/CrmContext';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { requestWorkspace } from '../lib/workspaceApi';
import { useLanguage } from '../locales/language';

const path = '/admin/sessions';
const GROUPS = { staffHours: 'Staff sign-ins expire after', clientHours: 'Client sign-ins expire after' };
// The hours the API accepts (SESSION_HOURS in core-system/crm/repository.py).
const CHOICES = [1, 4, 8, 12, 24, 3 * 24, 7 * 24, 14 * 24, 30 * 24];

// How long people stay signed in before the CRM asks for their password, and their code, again.
export default function SignInExpirySettings() {
  const { t } = useLanguage();
  const { notify } = useCrm();
  const { data, loading, error, reload } = useWorkspaceData(path);
  const [draft, setDraft] = useState({});
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState('');

  if (!data) return error
    ? <div className="flex flex-wrap items-center gap-3" role="alert"><span>{t(error.message)}</span><SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton></div>
    : <p role="status" className="text-sm">{t('Loading…')}</p>;

  const values = { ...data, ...draft };
  const busy = pending || loading;

  async function save(event) {
    event.preventDefault();
    setPending(true);
    setFailure('');
    try {
      await requestWorkspace(path, 'PUT', values);
      notify('Sign-in expiry saved.');
      reload();
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-3" onSubmit={save}>
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(GROUPS).map(([group, label]) => (
          <label className="auth-field" key={group}>{t(label)}
            <select value={values[group]} disabled={busy} onChange={(event) => setDraft({ ...draft, [group]: Number(event.target.value) })}>
              {CHOICES.map((hours) => <option key={hours} value={hours}>{hours % 24 ? t`${hours} hours` : t`${hours / 24} days`}</option>)}
            </select>
          </label>
        ))}
      </div>
      <p className="text-xs text-muted">{t('The time counts from when someone signs in, even while they are working. A shorter time also applies to people who are signed in now. A longer time starts at their next sign-in.')}</p>
      {failure && <p role="alert" className="text-sm text-danger">{t(failure)}</p>}
      <PrimaryButton type="submit" disabled={busy || Object.keys(GROUPS).every((group) => values[group] === data[group])}>
        {t(pending ? 'Saving…' : 'Save settings')}
      </PrimaryButton>
    </form>
  );
}
