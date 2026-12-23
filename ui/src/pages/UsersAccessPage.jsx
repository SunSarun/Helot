import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Building2, MailClock, Pencil, Shield, ShieldAlert, ShieldCheck, UsersRound } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { ACCESS_ROLES } from '../data/accessRoles';
import FilterBar from '../components/ui/FilterBar';
import { useListFilters } from '../lib/useListFilters';
import { memberFilters } from '../lib/listFilters';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  KpiRow,
  StatusBadge,
  AvatarMonogram,
  Modal,
  Card,
  CardHeader,
  SegmentedTabs,
} from '../components/ui/Primitives';

const PERMISSION_LABELS = [
  { key: 'clientsView', label: 'View Client Profiles' },
  { key: 'clientsAll', label: 'Access all client companies' },
  { key: 'clientsEdit', label: 'Register & Edit Client Details' },
  { key: 'confidentialDocs', label: 'Access Confidential Tax/Legal Info' },
  { key: 'servicesManage', label: 'Update service progress' },
  { key: 'contractsManage', label: 'Manage Service Contracts' },
  { key: 'tasksManage', label: 'View & update tasks' },
  { key: 'tasksAssign', label: 'Assign tasks and set deadlines' },
  { key: 'communicationsManage', label: 'Manage client communications' },
  { key: 'internalChat', label: 'Message team members' },
  { key: 'contactsManage', label: 'Manage client contacts' },
  { key: 'reservationsManage', label: 'Manage consultations' },
  { key: 'campaignsManage', label: 'Manage campaigns' },
  { key: 'historyView', label: 'View activity history' },
  { key: 'recordsDelete', label: 'Delete records' },
  { key: 'billingManage', label: 'Create Invoices & Record Payments' },
  { key: 'reportsExport', label: 'Export Analytics Reports' },
  { key: 'userAdmin', label: 'Manage user accounts and roles' },
  { key: 'portalAccess', label: 'Access Client Portal' },
];

// Client company logins (role "User") sign in to the portal, not the workspace: they are listed apart from staff.
const isPortalLogin = (user) => user.role === 'User';
const STAFF_ROLES = ACCESS_ROLES.filter(({ name }) => name !== 'User');

export default function UsersAccessPage() {
  const { t } = useLanguage();
  const { activeUser, users, clients, rolePermissions, openModal } = useCrm();
  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.companyName])), [clients]);

  const [params, setParams] = useSearchParams();
  const audience = params.get('tab') === 'portal' ? 'portal' : 'staff';
  const [selectedRole, setSelectedRole] = useState(null);

  const staff = useMemo(() => users.filter((user) => !isPortalLogin(user)), [users]);
  const portalLogins = useMemo(() => users.filter(isPortalLogin), [users]);
  const roles = {
    any: t`All roles (${staff.length})`,
    options: STAFF_ROLES.map(({ name }) => ({ value: name, label: `${t(name)} (${staff.filter((u) => u.role === name).length})` })),
  };

  const kpis = useMemo(() => ({
    staff: staff.length,
    admins: staff.filter((u) => u.role === 'Administrator').length,
    portal: portalLogins.length,
    companies: new Set(portalLogins.map((u) => u.customerClientId).filter(Boolean)).size,
    invited: users.filter((u) => u.status === 'Invited').length,
  }), [users, staff, portalLogins]);

  const members = audience === 'staff' ? staff : portalLogins;
  // Whether each account has two-step sign-in. Someone who has not joined yet cannot have it.
  const twoStep = (user) => (user.twoStep
    ? <p className="mt-1 flex items-center gap-1 text-xs text-success"><ShieldCheck size={13} aria-hidden="true" />{t('Two-step sign-in')}</p>
    : user.status === 'Active' && <p className="mt-1 flex items-center gap-1 text-xs text-warning"><ShieldAlert size={13} aria-hidden="true" />{t('No two-step sign-in yet')}</p>);
  const company = (user) => clientNames.get(user.customerClientId) || '';
  const list = useListFilters(memberFilters(members, { staff: audience === 'staff', roles, companyOf: company }));
  const filteredUsers = members
    .filter((u) => list.matches(u, [u.name, u.email, company(u), u.role, u.department, t(u.role), t(u.department)]))
    // Staff by name; portal logins grouped by company.
    .sort((left, right) => (audience === 'staff' ? 0 : company(left).localeCompare(company(right))) || left.name.localeCompare(right.name));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("User accounts")}
        subtitle={t("Who can sign in, their role, and which clients they can see.")}
        actions={(
          <>
            <SecondaryButton onClick={() => openModal('inviteUser', { role: 'User' })}>{t('Invite client')}</SecondaryButton>
            <PrimaryButton onClick={() => openModal('inviteUser')}>{t("Invite staff")}</PrimaryButton>
          </>
        )}
      />

      <KpiRow>
        <KpiCard icon={UsersRound} label={t("Staff")} value={kpis.staff} subtext={t("All departments")} />
        <KpiCard icon={ShieldCheck} iconBg="bg-teal-soft" iconText="text-teal" label={t("Administrators")} value={kpis.admins}
          subtext={t("Full system access")} subtextColor="text-teal" />
        <KpiCard icon={Building2} iconBg="bg-success-soft" iconText="text-success" label={t("Portal logins")} value={kpis.portal}
          subtext={t`${kpis.companies} companies`} />
        <KpiCard icon={MailClock} iconBg="bg-warning-soft" iconText="text-warning" label={t("Pending invitations")} value={kpis.invited}
          subtext={t("Awaiting acceptance")} subtextColor={kpis.invited ? 'text-warning' : 'text-muted'} />
      </KpiRow>

      <Card className="overflow-hidden">
        <CardHeader
          title={t("Members")}
          description={audience === 'staff' ? t("People with access to Shalom Solution CRM") : t("Client company users who sign in to the portal.")}
          actions={<SegmentedTabs label={t("Members")} value={audience} onChange={(value) => setParams(value === 'portal' ? { tab: value } : {}, { replace: true })} options={[
            { value: 'staff', label: t`Staff (${staff.length})` },
            { value: 'portal', label: t`Portal logins (${portalLogins.length})` },
          ]} />}
        />
        <FilterBar key={audience} list={list} placeholder="Search members" summary={t`${filteredUsers.length} results`} className="border-t" />
        <SelectableList rows={filteredUsers} kind="users" describe={r => r.name + ' · ' + r.email}>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col" className="cell-check"><SelectAllCheck /></th>
                  <th scope="col">{t("Name")}</th>
                  <th scope="col" className="hidden sm:table-cell">{audience === 'staff' ? t("Role") : t("Company")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Status")}</th>
                  <th scope="col" className="cell-actions"><span className="sr-only">{t("Actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 && (
                  <tr><td colSpan={5} className="py-12 text-center text-sm text-muted">{t('No members match these filters.')}</td></tr>
                )}
                {filteredUsers.map((user) => {
                  const role = ACCESS_ROLES.find(({ name }) => name === user.role);
                  const company = clientNames.get(user.customerClientId);
                  const detail = audience === 'staff'
                    ? <><span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${role?.badgeBg ?? 'bg-tint'} ${role?.badgeText ?? 'text-muted'}`}>{t(user.role)}</span>
                      {user.department && <span className="block text-xs text-muted">{t(user.department)}</span>}</>
                    : <><span className="font-medium text-ink">{company || '—'}</span>
                      {user.companyAdmin && <span className="block text-xs text-muted">{t('Company admin')}</span>}</>;
                  return (
                    <tr key={user.id}>
                      <td className="cell-check"><RowCheck row={user} /></td>
                      <td>
                        <div className="flex min-w-0 items-center gap-3">
                          <AvatarMonogram initials={user.initials} src={user.photo} bg={role?.badgeBg} text={role?.badgeText} size="circle" />
                          <div className="min-w-0">
                            <p className="font-semibold text-ink [overflow-wrap:anywhere]">
                              {user.name}{user.id === activeUser.id && <span className="ml-1.5 text-xs font-medium text-muted">{t('(you)')}</span>}
                            </p>
                            <p className="text-xs text-muted [overflow-wrap:anywhere]">{user.email}</p>
                            <div className="mt-1 sm:hidden">{detail}<StatusBadge label={user.status} className="mt-1" />{twoStep(user)}</div>
                          </div>
                        </div>
                      </td>
                      <td className="hidden sm:table-cell">{detail}</td>
                      <td className="hidden sm:table-cell"><StatusBadge label={user.status} />{twoStep(user)}</td>
                      <td className="cell-actions">
                        <button type="button" aria-label={t`Edit account of ${user.name}`} aria-haspopup="dialog" onClick={() => openModal('editMember', user)}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer">
                          <Pencil size={14} aria-hidden="true" /><span className="hidden md:inline">{t('Edit')}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SelectableList>
      </Card>

      <Card as="section" aria-labelledby="access-roles-title">
        <CardHeader id="access-roles-title" title={t("Access roles")} description={t("Department & responsibility permission profiles")} />
        <div className="grid gap-3 border-t border-line p-5 sm:grid-cols-2 xl:grid-cols-5">
          {ACCESS_ROLES.map((role) => (
            <button
              type="button"
              key={role.id}
              onClick={() => setSelectedRole(role)}
              aria-haspopup="dialog"
              className="flex flex-col items-start gap-2 rounded-xl border border-line p-4 text-left transition-colors hover:border-line-strong hover:bg-inset cursor-pointer"
            >
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${role.badgeBg} ${role.badgeText}`}>{t(role.badgeLabel)}</span>
              <span className="text-sm font-semibold text-ink">{t(role.name)}</span>
              <span className="text-xs text-muted">{t(role.description)}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Role Permission Matrix Modal */}
      <Modal
        open={Boolean(selectedRole)}
        onClose={() => setSelectedRole(null)}
        title={selectedRole ? t`${t(selectedRole.name)} — Permissions` : ''}
        subtitle={selectedRole ? t(selectedRole.description) : ''}
      >
        {selectedRole && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-brand-text bg-brand-softer p-3 rounded-xl border border-line">
              <Shield className="w-4 h-4 shrink-0" />
              <span>
                {t("Confidential client protection is enforced per department and assigned responsibility.")}
              </span>
            </div>
            <div className="divide-y divide-line-soft">
              {PERMISSION_LABELS.map((perm) => {
                const allowed = Boolean(rolePermissions?.[selectedRole.name]?.[perm.key]);
                return (
                  <div key={perm.key} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <span className="font-medium text-ink">{t(perm.label)}</span>
                    <StatusBadge label={allowed ? 'Allowed' : 'Restricted'} />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end pt-2">
              <SecondaryButton onClick={() => setSelectedRole(null)}>{t("Close")}</SecondaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
