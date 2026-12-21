import { useState } from 'react';
import { useCrm } from '../../context/CrmContext';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { useLanguage } from '../../locales/language';
import { SecondaryButton } from './Primitives';

export default function PrimaryContactPicker({ path, current, onSaved, hint }) {
  const { t } = useLanguage();
  const { switchPrimaryContact, saving } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData(path);
  const [choice, setChoice] = useState('');
  const people = data?.people || [];
  const selected = people.find((p) => (p.userId || p.contactId) === choice);

  async function submit(event) {
    event.preventDefault();
    if (!selected) return;
    const payload = selected.userId ? { userId: selected.userId } : { contactId: selected.contactId };
    if (await switchPrimaryContact(path, payload)) {
      setChoice('');
      reload();
      onSaved?.();
    }
  }

  return <form onSubmit={submit} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl bg-[#F8F7FA] p-4">
    <label className="auth-field min-w-0 grow">
      {t('Primary contact')}
      <select value={selected ? choice : ''} onChange={(event) => setChoice(event.target.value)} disabled={loading || saving || !people.length}>
        <option value="">{current || t('Choose a person')}</option>
        {people.map((person) => <option key={person.userId || person.contactId} value={person.userId || person.contactId}>{person.name}</option>)}
      </select>
    </label>
    <SecondaryButton type="submit" disabled={!selected || loading || saving}>{t('Change primary contact')}</SecondaryButton>
    {error && <p role="alert" className="w-full text-sm text-[#A42843]">{t(error.message)} <button type="button" onClick={reload}>{t('Retry')}</button></p>}
    {data && !error && !people.length && <p className="w-full text-xs text-[#766E84]">{t('No other eligible people in this company.')}</p>}
    {hint && <p className="w-full text-xs text-[#766E84]">{t(hint)}</p>}
  </form>;
}
