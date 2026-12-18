import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { Pencil, Shield, Check, X } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { ACCESS_ROLES } from '../data/accessRoles';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  SearchInput,
  StatusBadge,
  AvatarMonogram,
  Modal,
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
  { key: 'contactsManage', label: 'Manage client contacts' },
  { key: 'reservationsManage', label: 'Manage reservations' },
  { key: 'campaignsManage', label: 'Manage campaigns' },
  { key: 'historyView', label: 'View activity history' },
  { key: 'billingManage', label: 'Create Invoices & Record Payments' },
  { key: 'reportsExport', label: 'Export Analytics Reports' },
  { key: 'userAdmin', label: 'Manage Users & Access Roles' },
  { key: 'portalAccess', label: 'Access Client Portal' },
];

export default function UsersAccessPage() {
  const { t } = useLanguage();
  const { users, clients, rolePermissions, openModal } = useCrm();
  const clientNames = new Map(clients.map((client) => [client.id, client.companyName]));

  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState(null);

  const kpis = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.role === 'Administrator').length;
    const agents = users.filter((u) => u.role === 'Agent').length;
    const invited = users.filter((u) => u.status === 'Invited').length;
    return { total, admins, agents, invited };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        t(u.role).toLowerCase().includes(q) ||
        t(u.department).toLowerCase().includes(q)
    );
  }, [users, search, t]);


  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Users & Access")}
        subtitle={t("Manage workspace members, roles, and permissions to client information.")}
        actions={
          <div className="flex flex-wrap gap-2">
            <SecondaryButton onClick={() => openModal('inviteUser', { role: 'User' })}>
              {t('Invite Customer')}
            </SecondaryButton>
            <PrimaryButton onClick={() => openModal('inviteUser')}>{t("Invite Staff")}</PrimaryButton>
          </div>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="W"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Workspace users")}
          value={kpis.total}
          subtext={t("All departments")}
        />
        <KpiCard
          code="A"
          iconBg="bg-[#E6F4F2]"
          iconText="text-[#0F6B66]"
          label={t("Administrators")}
          value={kpis.admins}
          subtext={t("Full system access")}
          subtextColor="text-[#0F6B66]"
        />
        <KpiCard
          code="S"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Agents")}
          value={kpis.agents}
          subtext={t("Role-based access")}
        />
        <KpiCard
          code="P"
          iconBg="bg-[#FDF4E3]"
          iconText="text-[#9A6314]"
          label={t("Pending invitations")}
          value={kpis.invited}
          subtext={t("Awaiting acceptance")}
          subtextColor="text-[#9A6314]"
        />
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Workspace Members */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Workspace members")}</h2>
              <p className="text-xs text-[#766E84] mt-0.5">
                {t("People with access to Shalom Solution CRM")}
              </p>
            </div>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("Search members")}
              className="sm:w-52"
            />
          </div>

          <div className="divide-y divide-[#F1EFF5]">
            {filteredUsers.map((user) => (
              <div
                key={user.id}
                className="py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-[200px] flex-1">
                  <AvatarMonogram
                    initials={user.initials}
                    bg="bg-[#F3ECF8]"
                    text="text-[#4F2170]"
                    size="circle"
                  />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-bold text-[#1E1926] truncate">
                      {user.name}
                    </p>
                    <p className="text-xs text-[#8E869C] truncate">{user.email}</p>
                  </div>
                </div>

                <div className="text-xs text-[#4E465C] font-medium min-w-[125px]">
                  <p>{t(user.role)}</p>
                  <p className="text-[11px] text-[#8E869C]">{clientNames.get(user.customerClientId) || t(user.department)}</p>
                </div>

                <div className="shrink-0">
                  <StatusBadge label={user.status} />
                </div>

                <button type="button" aria-label={t`Edit access for ${user.name}`}
                  onClick={() => openModal('editMember', user)}
                  className="shrink-0 rounded-lg p-2 text-[#665D74] hover:bg-[#F1EFF5]">
                  <Pencil size={15} />
                </button>
              </div>
            ))}
          </div>

          <div className="pt-4 mt-2 border-t border-[#F1EFF5] text-[11px] text-[#8E869C]">
            {t("Role-based access controls protect confidential client registration and tax records across departments.")}
          </div>
        </div>

        {/* Access Roles */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="mb-4">
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Access roles")}</h2>
            <p className="text-xs text-[#766E84] mt-0.5">
              {t("Department & responsibility permission profiles")}
            </p>
          </div>

          <div className="divide-y divide-[#F1EFF5]">
            {ACCESS_ROLES.map((role) => (
              <button
                type="button"
                key={role.id}
                onClick={() => setSelectedRole(role)}
                className="block w-full py-4 px-2 text-left hover:bg-[#FAF9FC] rounded-xl cursor-pointer transition-colors"
              >
                <div className="flex items-start gap-3">
                  <AvatarMonogram
                    initials={role.code}
                    bg={role.avatarBg}
                    text={role.avatarText}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1E1926]">{t(role.name)}</p>
                    <p className="text-xs text-[#766E84] mt-0.5">{t(role.description)}</p>
                    <span
                      className={`inline-block mt-2.5 px-3 py-1 rounded-full text-[11px] font-semibold ${role.badgeBg} ${role.badgeText}`}
                    >
                      {t(role.badgeLabel)}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Role Permission Matrix Modal */}
      <Modal
        open={Boolean(selectedRole)}
        onClose={() => setSelectedRole(null)}
        title={selectedRole ? t`${t(selectedRole.name)} — Permissions` : ''}
        subtitle={selectedRole?.description}
      >
        {selectedRole && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-[#4F2170] bg-[#F8F5FB] p-3 rounded-xl border border-[#ECE9F1]">
              <Shield className="w-4 h-4 shrink-0" />
              <span>
                {t("Confidential client protection is enforced per department and assigned responsibility.")}
              </span>
            </div>
            <div className="divide-y divide-[#F1EFF5]">
              {PERMISSION_LABELS.map((perm) => {
                const allowed = Boolean(rolePermissions?.[selectedRole.name]?.[perm.key]);
                return (
                  <div key={perm.key} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#2D2638]">{t(perm.label)}</span>
                    {allowed ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1E6F43]">
                        <Check className="w-3.5 h-3.5" /> {t("Allowed")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#8E869C]">
                        <X className="w-3.5 h-3.5" /> {t("Restricted")}
                      </span>
                    )}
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
