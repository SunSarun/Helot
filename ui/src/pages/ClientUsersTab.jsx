import PrimaryContactPicker from '../components/ui/PrimaryContactPicker';
import { Link } from 'react-router';
import { UserPlus } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useLanguage } from '../locales/language';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { companyPeople, loginCounts } from '../lib/companyPeople';
import { AvatarMonogram, PrimaryButton, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?';
const linkClass = 'font-semibold text-[#401457] underline-offset-4 hover:underline';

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
  // The login linked to the primary contact is the company admin in the portal.
  const withoutAdmin = activeRole.permissions.clientsEdit && accounts.length > 0 && !accounts.some((account) => account.companyAdmin && account.status !== 'Inactive');
  const stats = [
    { label: 'People', value: counts.people, tone: 'text-[#1E1926]' },
    { label: 'Can sign in', value: counts.active, tone: 'text-[#1E6F43]' },
    { label: 'Invited', value: counts.invited, tone: 'text-[#9A6314]' },
    { label: 'No login', value: counts.withoutLogin, tone: 'text-[#665D74]' },
  ];
  const lastSignIn = (account) => {
    if (account.status === 'Invited') return t('Awaiting acceptance');
    if (account.status === 'Inactive') return t('Sign-in turned off');
    return account.lastLogin ? t`Last sign-in ${account.lastLogin}` : t('Never signed in');
  };

  return (
    <div className="bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-[16px] font-bold text-[#1E1926]">{t('Users')}</h3>
          <p className="text-xs text-[#766E84]">{t`Contact persons and client portal logins for ${client.companyName}.`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/contacts?client=${encodeURIComponent(client.id)}`}
            className="inline-flex items-center justify-center rounded-lg border border-[#E4E0EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#2D2638] hover:bg-[#F8F7FA]">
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
        <p role="note" className="mb-5 rounded-xl border border-[#F0DDB4] bg-[#FFFBF3] px-4 py-3 text-xs text-[#76480D]">
          {t('This company has no company admin, so nobody can invite colleagues in the portal. Choose the portal login of the person who should manage them as the primary contact.')}
        </p>
      )}

      <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl bg-[#F8F7FA] px-4 py-3">
            <dt className="text-xs font-medium text-[#766E84]">{t(stat.label)}</dt>
            <dd className={`mt-0.5 text-xl font-bold tabular-nums ${stat.tone}`}>{stat.value}</dd>
          </div>
        ))}
      </dl>

      {loading && !data && <p role="status" className="mb-3 text-xs text-[#766E84]">{t('Loading contacts…')}</p>}
      {error && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#FCE9ED] px-4 py-3 text-sm text-[#A42843]">
          <span>{t(error.message)}</span>
          <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
        </div>
      )}

      {people.length === 0 ? (
        <p className="rounded-xl bg-[#F8F7FA] p-4 text-sm text-[#766E84]">
          {t(canManageUsers ? 'No contacts or portal users yet. Invite a user to give this company portal access.' : 'No contacts or portal users yet.')}
        </p>
      ) : (
        <ul className="divide-y divide-[#F1EFF5]" aria-label={t('Company users')}>
          {people.map((person) => {
            const { account } = person;
            const member = account && canManageUsers && users.find((item) => item.id === account.id);
            const signsInAs = account && person.isContact && account.email.toLocaleLowerCase() !== (person.email || '').toLocaleLowerCase();
            const canInvite = canManageUsers && !account && EMAIL.test(person.email || '');
            return (
              <li key={person.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
                <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
                  <AvatarMonogram initials={account?.initials || initials(person.name)} src={account?.photo} size="circle"
                    bg={account?.status === 'Active' ? 'bg-[#E6F4EC]' : 'bg-[#F1EFF5]'}
                    text={account?.status === 'Active' ? 'text-[#1E6F43]' : 'text-[#625A70]'} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[13.5px] font-bold text-[#1E1926]">{person.name}</span>
                      {person.primary && <StatusBadge label="Primary contact" />}
                      {account?.companyAdmin && <StatusBadge label="Company admin" />}
                    </p>
                    {person.jobTitle && <p className="text-xs text-[#665D74]">{person.jobTitle}</p>}
                    <p className="break-words text-xs text-[#8E869C]">
                      {[person.email, person.phone].filter(Boolean).join(' · ') || '—'}
                    </p>
                    {!person.isContact && <p className="text-xs text-[#8E869C]">{t('Portal account, not saved as a contact')}</p>}
                  </div>
                </div>
                <div className="min-w-0 text-xs text-[#766E84] sm:basis-52">
                  {account ? <>
                    <p>{lastSignIn(account)}</p>
                    {signsInAs && <p className="break-words">{t`Signs in as ${account.email}`}</p>}
                  </> : <p>{t('No portal login')}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {account && (member
                    ? <StatusBadge label={account.status} actionLabel={t`Edit access for ${account.name}`} onClick={() => openModal('editMember', member)} />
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
      )}
    </div>
  );
}
