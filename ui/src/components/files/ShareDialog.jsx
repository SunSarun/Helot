import { useEffect, useState } from 'react';
import { AlertTriangle, Plus, X } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { ACCESS_LABEL, driveApi } from '../../lib/drive';
import { useLanguage } from '../../locales/language';
import { Modal, PrimaryButton, SecondaryButton } from '../ui/Primitives';

const inputClass = 'w-full rounded-xl border border-[#E5E1ED] bg-[#F8F7FA] px-3 py-2.5 text-sm text-[#1E1926] outline-none focus:border-[#401457]/40 focus:bg-white';
const TYPE_LABEL = { user: 'Person', role: 'Role', staff: 'All staff', client: 'Client company' };
const key = (share) => `${share.type}:${share.id}`;

// Who a file or folder is shared with: people, staff roles, all staff, or client companies
// (view only, through their portal). Saving replaces the list; removed shares stay on record.
export default function ShareDialog({ item, onClose, onSaved }) {
  const { t } = useLanguage();
  const { notify, refresh } = useCrm();
  const [targets, setTargets] = useState(null);
  const [rows, setRows] = useState([]);
  const [inherited, setInherited] = useState([]);
  const [error, setError] = useState('');
  const [type, setType] = useState('user');
  const [target, setTarget] = useState('');
  const [access, setAccess] = useState('view');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([driveApi.targets(), driveApi.shares(item.id)])
      .then(([options, current]) => {
        if (!active) return;
        setTargets(options);
        setRows(current.shares);
        setInherited(current.inherited);
      })
      .catch((failure) => {
        if (failure.status === 401) refresh();
        if (active) setError(failure.message);
      });
    return () => { active = false; };
  }, [item.id, refresh]);

  const added = new Set(rows.map(key));
  const choices = !targets ? [] : {
    user: targets.people.map((person) => ({ id: person.id, label: person.label, detail: person.role })),
    role: targets.roles,
    staff: [{ id: '', label: 'All staff' }],
    client: targets.clients,
  }[type].filter((choice) => !added.has(`${type}:${choice.id}`));
  const chosen = choices.find((choice) => choice.id === target) || (type === 'staff' ? choices[0] : null);
  const hasClient = rows.some((row) => row.type === 'client');
  // A client folder already reaches its company, and no other company may see it: colleagues only.
  const types = Object.entries(TYPE_LABEL).filter(([value]) => !(item.clientFolder && value === 'client'));

  const add = () => {
    if (!chosen) return;
    setRows((current) => [...current, { type, id: chosen.id, label: chosen.label, access: type === 'client' ? 'view' : access }]);
    setTarget('');
  };

  async function save() {
    setSaving(true);
    setError('');
    try {
      await driveApi.saveShares(item.id, rows.map(({ type: kind, id, access: level }) => ({ type: kind, id, access: level })));
      notify('Sharing updated.');
      onSaved();
    } catch (failure) {
      if (failure.status === 401) refresh();
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="max-w-xl" title={t`Share ${item.name}`}
      subtitle={item.kind === 'folder' ? t('Everything inside this folder is shared too.') : t('People you add can find it under Shared with me.')}>
      {!targets && !error && <p role="status" className="py-6 text-center text-sm text-[#766E84]">{t('Loading…')}</p>}
      {targets && (
        <div className="space-y-5">
          <fieldset className="space-y-2.5">
            <legend className="mb-2 text-xs font-semibold text-[#4E465C]">{item.clientFolder ? t('Add people or a role') : t('Add people, a role, or a client company')}</legend>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)_minmax(0,8rem)]">
              <select aria-label={t('Share with')} className={inputClass} value={type}
                onChange={(event) => { setType(event.target.value); setTarget(''); if (event.target.value === 'client') setAccess('view'); }}>
                {types.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
              {type === 'staff' ? (
                <p className="flex items-center rounded-xl bg-[#F8F7FA] px-3 py-2.5 text-sm text-[#4E465C]">{t('Everyone on the team')}</p>
              ) : (
                <select aria-label={t(TYPE_LABEL[type])} className={inputClass} value={target} onChange={(event) => setTarget(event.target.value)}>
                  <option value="">{choices.length ? t('Choose…') : t('Nobody left to add')}</option>
                  {choices.map((choice) => (
                    <option key={choice.id} value={choice.id}>{t(choice.label)}{choice.detail ? ` · ${t(choice.detail)}` : ''}</option>
                  ))}
                </select>
              )}
              <select aria-label={t('Access')} className={inputClass} value={type === 'client' ? 'view' : access}
                disabled={type === 'client'} onChange={(event) => setAccess(event.target.value)}>
                <option value="view">{t('Can view')}</option>
                {type !== 'client' && <option value="edit">{t('Can edit')}</option>}
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#766E84]">
                {type === 'client' ? t('Client companies can only view and download, from their portal.') : t('Can edit lets them add files and folders inside.')}
              </p>
              <SecondaryButton onClick={add} disabled={!chosen} className="px-3! py-1.5! text-xs!">
                <Plus size={14} aria-hidden="true" />{t('Add')}
              </SecondaryButton>
            </div>
          </fieldset>

          <section aria-label={t('Shared with')} className="space-y-2">
            <h3 className="text-xs font-semibold text-[#4E465C]">{t('Shared with')}</h3>
            {rows.length === 0 ? (
              <p className="rounded-xl bg-[#F8F7FA] px-3.5 py-3 text-sm text-[#766E84]">{t('Not shared yet. Only people who already have access see it.')}</p>
            ) : (
              <ul className="divide-y divide-[#F1EFF5] rounded-xl border border-[#ECE9F1]">
                {rows.map((row) => (
                  <li key={key(row)} className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-semibold text-[#1E1926]">{t(row.label)}</p>
                      <p className="text-[11px] text-[#766E84]">{t(TYPE_LABEL[row.type])}</p>
                    </div>
                    {row.type === 'client' ? (
                      <span className="text-xs font-medium text-[#766E84]">{t('View only')}</span>
                    ) : (
                      <select aria-label={t`Access for ${t(row.label)}`} className="rounded-lg border border-[#E5E1ED] bg-white px-2 py-1.5 text-xs text-[#2D2638]"
                        value={row.access} onChange={(event) => setRows((current) => current.map((entry) => (key(entry) === key(row) ? { ...entry, access: event.target.value } : entry)))}>
                        <option value="view">{t('Can view')}</option>
                        <option value="edit">{t('Can edit')}</option>
                      </select>
                    )}
                    <button type="button" aria-label={t`Stop sharing with ${t(row.label)}`}
                      onClick={() => setRows((current) => current.filter((entry) => key(entry) !== key(row)))}
                      className="rounded-lg p-1.5 text-[#766E84] hover:bg-[#F5F4F8] hover:text-[#1E1926] cursor-pointer">
                      <X size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {inherited.length > 0 && (
              <p className="text-[11px] text-[#766E84]">
                {t('Also shared through a folder above:')} {inherited.map((share) => `${t(share.label)} (${t(ACCESS_LABEL[share.access])})`).join(', ')}
              </p>
            )}
          </section>

          {item.clientFolder && (
            <p className="flex gap-2 rounded-xl border border-[#F0DDB4] bg-[#FFFBF3] px-3.5 py-3 text-xs text-[#76480D]">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t('This is in a client folder, so that client can already open and download it. Add colleagues here.')}</span>
            </p>
          )}
          {hasClient && (
            <p className="flex gap-2 rounded-xl border border-[#F0DDB4] bg-[#FFFBF3] px-3.5 py-3 text-xs text-[#76480D]">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{item.kind === 'folder'
                ? t('The client companies listed can open and download everything in this folder, including files added later.')
                : t('The client companies listed can open and download this file from their portal.')}</span>
            </p>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-4 text-sm font-semibold text-[#A42843]">{t(error)}</p>}
      <div className="mt-6 flex justify-end gap-2.5">
        <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
        <PrimaryButton onClick={save} disabled={!targets || saving}>{saving ? t('Saving…') : t('Save sharing')}</PrimaryButton>
      </div>
    </Modal>
  );
}
