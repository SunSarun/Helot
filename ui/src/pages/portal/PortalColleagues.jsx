import { useState } from 'react';
import { Copy, UserPlus } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { requestWorkspace } from '../../lib/workspaceApi';
import { AvatarMonogram, Modal, PrimaryButton, SecondaryButton, StatusBadge } from '../../components/ui/Primitives';
import FilterBar from '../../components/ui/FilterBar';
import RowMenu from '../../components/ui/RowMenu';
import { colleagueFilters, worthFiltering } from '../../lib/listFilters';
import { useListFilters } from '../../lib/useListFilters';

const path = '/portal/colleagues';
const menuItem = 'w-full px-3.5 py-2 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer';
const inviteUrl = (token) => `${window.location.origin}/registration?invite=${encodeURIComponent(token)}`;

// The one-time link for a colleague, ready to copy and send.
function InvitationLink({ invitation, onClose }) {
  const { t } = useLanguage();
  const { notify } = useCrm();
  async function copy() {
    try {
      await navigator.clipboard.writeText(invitation.url);
      notify('Invitation link copied.');
    } catch {
      notify('Select the invitation link and copy it.', 'info');
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t`Share this one-time link with ${invitation.email}. It expires after seven days.`}</p>
      <input readOnly value={invitation.url} aria-label={t('Invitation link')} onFocus={(event) => event.target.select()}
        className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm" />
      <div className="flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>{t('Close')}</SecondaryButton>
        <PrimaryButton onClick={copy}><Copy size={15} aria-hidden="true" />{t('Copy link')}</PrimaryButton>
      </div>
    </div>
  );
}

function InviteDialog({ onClose, onInvited }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({ name: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [invitation, setInvitation] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setFailure('');
    try {
      const { member, token } = await requestWorkspace(path, 'POST', form);
      setInvitation({ email: member.email, url: inviteUrl(token) });
      onInvited();
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={() => !busy && onClose()} title={t(invitation ? 'Invitation ready' : 'Invite a colleague')}>
      {invitation ? <InvitationLink invitation={invitation} onClose={onClose} /> : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-muted">{t('They join as a user: they see your company’s services, documents, invoices and messages.')}</p>
          <label className="auth-field">{t('Full name')}
            <input required maxLength={120} autoComplete="off" value={form.name} disabled={busy}
              onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </label>
          <label className="auth-field">{t('Work email')}
            <input required type="email" maxLength={254} autoComplete="off" value={form.email} disabled={busy}
              onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </label>
          {failure && <p role="alert" className="text-sm text-danger">{t(failure)}</p>}
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={onClose} disabled={busy}>{t('Cancel')}</SecondaryButton>
            <PrimaryButton type="submit" disabled={busy}>{t(busy ? 'Please wait…' : 'Create invitation')}</PrimaryButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

// Portal Settings → Colleagues. The company admin (the primary contact's login) invites colleagues,
// manages their sign-in and can hand the admin role on; everyone else is a user and sees the list.
export default function PortalColleagues() {
  const { t } = useLanguage();
  const { notify, makeCompanyAdmin } = useCrm();
  const { data, error, loading, reload } = useWorkspaceData(path);
  const [inviting, setInviting] = useState(false);
  const [invitation, setInvitation] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const manage = Boolean(data?.canManage);
  const list = useListFilters(colleagueFilters(), { local: true });
  const members = (data?.members ?? []).filter((member) => list.matches(member, [member.name, member.email]));

  async function act(run) {
    setBusy(true);
    setFailure('');
    try {
      await run();
      setConfirming(null);
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setBusy(false);
      reload();
    }
  }
  const memberPath = (member) => `${path}/${encodeURIComponent(member.id)}`;
  const newLink = (member) => act(async () => {
    const { token } = await requestWorkspace(`${memberPath(member)}/invitation`, 'POST', {});
    setInvitation({ email: member.email, url: inviteUrl(token) });
  });
  const turnOn = (member) => act(async () => {
    const { token } = await requestWorkspace(memberPath(member), 'PATCH', { status: 'Active' });
    if (token) setInvitation({ email: member.email, url: inviteUrl(token) });
    else notify('Sign-in turned back on.');
  });
  const turnOff = (member) => act(async () => {
    await requestWorkspace(memberPath(member), 'PATCH', { status: 'Inactive' });
    notify(member.status === 'Invited' ? 'Invitation cancelled.' : 'Sign-in turned off.');
  });
  const handOver = (member) => act(async () => {
    // makeCompanyAdmin reports its own errors; keep the dialog open when it fails.
    if (!await makeCompanyAdmin(member.id)) throw new Error('');
  });

  const signIn = (member) => {
    if (member.status === 'Invited') return t('Awaiting acceptance');
    if (member.status === 'Inactive') return t('Sign-in turned off');
    return member.lastLogin ? t`Last sign-in ${member.lastLogin}` : t('Never signed in');
  };
  const question = confirming && {
    admin: {
      title: t`Make ${confirming.member.name} the admin?`,
      text: t('They become your company’s primary contact and admin: they invite colleagues and change company details. You become a user.'),
      action: 'Make admin', run: () => handOver(confirming.member),
    },
    off: confirming.member.status === 'Invited' ? {
      title: t`Cancel the invitation for ${confirming.member.name}?`,
      text: t('Their invitation link stops working. Turn sign-in back on later to send a new link.'),
      action: 'Cancel invitation', run: () => turnOff(confirming.member),
    } : {
      title: t`Turn off sign-in for ${confirming.member.name}?`,
      text: t('They are signed out and cannot sign in until you turn it back on. Their messages and files stay.'),
      action: 'Turn off sign-in', run: () => turnOff(confirming.member),
    },
  }[confirming.kind];

  return (
    <div className="space-y-4">
      {loading && !data && <p role="status" className="text-sm text-muted">{t('Loading…')}</p>}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(error.message)} <SecondaryButton onClick={reload}>{t('Retry')}</SecondaryButton>
        </p>
      )}
      {data && <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="min-w-0 flex-1 basis-64 text-sm text-muted">
            {manage ? t('You are the admin, because you are your company’s primary contact. Invite colleagues here; they join as users.')
              : data.adminName ? t`${data.adminName} is your company’s admin and invites colleagues. Ask them to add someone.`
                : t('Your company has no admin yet. Ask our team to make your primary contact’s login the admin.')}
          </p>
          {manage && (
            <PrimaryButton onClick={() => setInviting(true)} disabled={data.members.length >= data.limit}>
              <UserPlus size={16} aria-hidden="true" />{t('Invite colleague')}
            </PrimaryButton>
          )}
        </div>
        {manage && data.members.length >= data.limit && (
          <p className="text-xs text-warning">{t('Your company has reached the limit of 50 portal logins. Ask our team for help.')}</p>
        )}
        {failure && <p role="alert" className="text-sm text-danger">{t(failure)}</p>}
        {worthFiltering(data.members) && (
          <FilterBar list={list} placeholder="Search by name" searchClassName="sm:w-60" className="px-0!" summary={t`${members.length} results`} />
        )}
        {data.members.length > 0 && !members.length && <p className="py-4 text-sm text-muted">{t('No matching colleagues.')}</p>}
        <ul className="divide-y divide-line-soft" aria-label={t('Colleagues')}>
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                <AvatarMonogram initials={member.initials} src={member.photo} size="circle"
                  bg={member.status === 'Active' ? 'bg-success-soft' : 'bg-tint'}
                  text={member.status === 'Active' ? 'text-success' : 'text-muted'} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{member.name}</span>
                    {member.you && <span className="text-xs text-muted">{t('(you)')}</span>}
                  </p>
                  <p className="text-xs text-muted [overflow-wrap:anywhere]">{member.email}</p>
                  {manage && <p className="text-xs text-faint">{signIn(member)}</p>}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusBadge label={member.role} />
                {member.status !== 'Active' && <StatusBadge label={member.status} />}
                {manage && !member.you && (
                  <RowMenu label={t`Actions for ${member.name}`}>
                    {member.status === 'Active' && (
                      <button type="button" className={menuItem} disabled={busy} onClick={() => setConfirming({ kind: 'admin', member })}>{t('Make admin')}</button>
                    )}
                    {member.status === 'Invited' && (
                      <button type="button" className={menuItem} disabled={busy} onClick={() => newLink(member)}>{t('New invitation link')}</button>
                    )}
                    {member.status === 'Inactive' ? (
                      <button type="button" className={menuItem} disabled={busy} onClick={() => turnOn(member)}>{t('Turn sign-in back on')}</button>
                    ) : (
                      <button type="button" className={`${menuItem} text-danger!`} disabled={busy} onClick={() => setConfirming({ kind: 'off', member })}>
                        {t(member.status === 'Invited' ? 'Cancel invitation' : 'Turn off sign-in')}
                      </button>
                    )}
                  </RowMenu>
                )}
              </div>
            </li>
          ))}
        </ul>
      </>}

      {inviting && <InviteDialog onClose={() => setInviting(false)} onInvited={reload} />}
      {invitation && (
        <Modal open onClose={() => setInvitation(null)} title={t('Invitation ready')}>
          <InvitationLink invitation={invitation} onClose={() => setInvitation(null)} />
        </Modal>
      )}
      {question && (
        <Modal open onClose={() => !busy && setConfirming(null)} title={question.title} maxWidth="max-w-md">
          <div className="space-y-4">
            <p className="text-sm text-muted">{question.text}</p>
            {failure && <p role="alert" className="text-sm text-danger">{t(failure)}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <SecondaryButton onClick={() => setConfirming(null)} disabled={busy}>{t('Cancel')}</SecondaryButton>
              <PrimaryButton onClick={question.run} disabled={busy}>{t(busy ? 'Please wait…' : question.action)}</PrimaryButton>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
