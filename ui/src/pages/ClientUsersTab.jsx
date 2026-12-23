import PrimaryContactPicker from '../components/ui/PrimaryContactPicker';
import { Link } from 'react-router';
import { UserPlus } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { companyPeople, loginCounts } from '../lib/companyPeople';
import FilterBar from '../components/ui/FilterBar';
import { personFilters } from '../lib/listFilters';
import { useListFilters } from '../lib/useListFilters';
import { AvatarMonogram, PrimaryButton, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?';
const linkClass = 'font-semibold text-brand-text underline-offset-4 hover:underline';

// The client page's Users tab: the company's contact persons and portal accounts in one list,
// with how many of them can sign in.
export default function ClientUsersTab({ client }) {
  const { t } = useLanguage();
  const { portalAccounts, users, activeRole, openModal } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData('/contacts');
  const canManageUsers = activeRole.permissions.userAdmin;
  const accounts = portalAccounts.filter((account) => account.clientId === client.id);
  // Until the contacts arrive, the client record still names its primary contact.
  const contacts = data
    ? data.contacts.filter((contact) => contact.clientId === client.id)
    : client.contactPerson ? [{ id: `primary-${client.id}`, name: client.contactPerson, email: client.email, phone: client.phone, primary: true }] : [];
  const people = companyPeople(contacts, accounts);
  const counts = loginCounts(people);
  const list = useListFilters(personFilters());
  const shown = people.filter((person) => list.matches(person, [person.name, person.email, person.phone, person.jobTitle, person.account?.email]));
  // The login linked to the primary contact is the company admin in the portal.
  const withoutAdmin = activeRole.permissions.clientsEdit && accounts.length > 0 && !accounts.some((account) => account.companyAdmin && account.status !== 'Inactive');
  const stats = [
    { label: 'People', value: counts.people, tone: 'text-ink' },
    { label: 'Can sign in', value: counts.active, tone: 'text-success' },
    { label: 'Invited', value: counts.invited, tone: 'text-warning' },
    { label: 'No login', value: counts.withoutLogin, tone: 'text-muted' },
  ];
  const lastSignIn = (account) => {
    if (account.status === 'Invited') return t('Awaiting acceptance');
    if (account.status === 'Inactive') return t('Sign-in turned off');
    return account.lastLogin ? t`Last sign-in ${account.lastLogin}` : t('Never signed in');
  };

  return (
    <div className="bg-surface rounded-2xl border border-line p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-base font-semibold text-ink">{t('Users')}</h3>
          <p className="text-xs text-muted">{t`Contact persons and client portal logins for ${client.companyName}.`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/contacts?client=${encodeURIComponent(client.id)}`}
            className="inline-flex items-center justify-center rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-canvas">
            {t(activeRole.permissions.contactsManage ? 'Manage contacts' : 'Contacts')}
          </Link>
          {canManageUsers && (
            <PrimaryButton onClick={() => openModal('inviteUser', { role: 'User', customerClientId: client.id })}>
              <UserPlus className="w-4 h-4" aria-hidden="true" /> {t('Invite user')}
            </PrimaryButton>
          )}
        </div>
      </div>

      {activeRole.permissions.clientsEdit &&
        <PrimaryContactPicker key={client.id} path={`/clients/${encodeURIComponent(client.id)}/primary-contact`} current={client.contactPerson} onSaved={reload}
          hint="The primary contact’s portal login is the company admin: it invites colleagues and changes company details in the portal. Choose a portal login to make that person the admin." />}
      {withoutAdmin && (
        <p role="note" className="mb-5 rounded-xl border border-warning-line bg-warning-softer px-4 py-3 text-xs text-warning-strong">
          {t('This company has no company admin, so nobody can invite colleagues in the portal. Choose the portal login of the person who should manage them as the primary contact.')}
        </p>
      )}

      <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl bg-canvas px-4 py-3">
            <dt className="text-xs font-medium text-muted">{t(stat.label)}</dt>
            <dd className={`mt-0.5 text-xl font-bold tabular-nums ${stat.tone}`}>{stat.value}</dd>
          </div>
        ))}
      </dl>

      {loading && !data && <p role="status" className="mb-3 text-xs text-muted">{t('Loading contacts…')}</p>}
      {error && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          <span>{t(error.message)}</span>
          <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
        </div>
      )}

      {people.length === 0 ? (
        <p className="rounded-xl bg-canvas p-4 text-sm text-muted">
          {t(canManageUsers ? 'No contacts or portal users yet. Invite a user to give this company portal access.' : 'No contacts or portal users yet.')}
        </p>
      ) : <>
        <FilterBar list={list} placeholder="Search by name" searchClassName="sm:w-60" className="-mx-6 border-t px-6!" summary={t`${shown.length} results`} />
        {!shown.length && <p className="py-8 text-center text-sm text-muted">{t('No matching records.')}</p>}
        <ul className="divide-y divide-line-soft" aria-label={t('Company users')}>
          {shown.map((person) => {
            const { account } = person;
            const member = account && canManageUsers && users.find((item) => item.id === account.id);
            const signsInAs = account && person.isContact && account.email.toLocaleLowerCase() !== (person.email || '').toLocaleLowerCase();
            const canInvite = canManageUsers && !account && EMAIL.test(person.email || '');
            return (
              <li key={person.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
                <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
                  <AvatarMonogram initials={account?.initials || initials(person.name)} src={account?.photo} size="circle"
                    bg={account?.status === 'Active' ? 'bg-success-soft' : 'bg-tint'}
                    text={account?.status === 'Active' ? 'text-success' : 'text-muted'} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[13.5px] font-bold text-ink">{person.name}</span>
                      {person.primary && <StatusBadge label="Primary contact" />}
                      {account?.companyAdmin && <StatusBadge label="Company admin" />}
                    </p>
                    {person.jobTitle && <p className="text-xs text-muted">{person.jobTitle}</p>}
                    <p className="break-words text-xs text-faint">
                      {[person.email, person.phone].filter(Boolean).join(' · ') || '—'}
                    </p>
                    {!person.isContact && <p className="text-xs text-faint">{t('Portal account, not saved as a contact')}</p>}
                  </div>
                </div>
                <div className="min-w-0 text-xs text-muted sm:basis-52">
                  {account ? <>
                    <p>{lastSignIn(account)}</p>
                    {signsInAs && <p className="break-words">{t`Signs in as ${account.email}`}</p>}
                  </> : <p>{t('No portal login')}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {account && (member
                    ? <StatusBadge label={account.status} actionLabel={t`Edit account of ${account.name}`} onClick={() => openModal('editMember', member)} />
                    : <StatusBadge label={account.status} />)}
                  {!account && !canInvite && <StatusBadge label="No login" />}
                  {canInvite && (
                    <button type="button" className={`text-xs ${linkClass}`}
                      aria-label={t`Invite ${person.name} to the portal`}
                      onClick={() => openModal('inviteUser', { role: 'User', customerClientId: client.id, name: person.name, email: person.email })}>
                      {t('Invite to portal')}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </>}
    </div>
  );
}
