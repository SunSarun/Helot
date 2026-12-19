import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { dueWithin } from '../lib/dates';
import { Bell, LayoutGrid, List } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  SearchInput,
  FilterSelect,
  StatusBadge,
  StatusChoice,
  AvatarMonogram,
  Modal,
} from '../components/ui/Primitives';

const COLUMNS = [
  { id: 'Not Started', label: 'Not Started', accent: 'text-[#625A70]' },
  { id: 'In Progress', label: 'In Progress', accent: 'text-[#146C66]' },
  { id: 'Review', label: 'Review', accent: 'text-[#9A6314]' },
  { id: 'Completed', label: 'Completed', accent: 'text-[#1E6F43]' },
];

function isTaskOverdue(task) {
  return task.isOverdue || task.status === 'Overdue';
}

function TaskDeadline({ task, compact = false, className = '' }) {
  const { formatDate } = useLanguage();
  const overdue = isTaskOverdue(task);
  const dueSoon = task.status !== 'Completed' && !overdue && dueWithin(task.dueFullDate);
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className={`whitespace-nowrap text-xs font-semibold ${overdue ? 'text-[#A42843]' : dueSoon ? 'text-[#9A6314]' : 'text-[#5A5268]'}`}>
        {formatDate(task.dueFullDate, !compact, compact ? task.dueDate : task.dueFullDate)}
      </span>
      {overdue && <StatusBadge label="Overdue" className="w-fit" />}
      {dueSoon && <StatusBadge label="Due this week" variant="Pending" className="w-fit whitespace-normal!" />}
    </div>
  );
}

export default function TasksPage() {
  const { t, formatDate } = useLanguage();
  const { tasks, activeRole, openModal, updateTask, sendTaskReminder, saving } = useCrm();

  const [viewMode, setViewMode] = useState('board');
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [params, setParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(params.get('record'));
  const selectedTask = tasks.find(({ id }) => id === selectedId);
  const closeTask = () => {
    setSelectedId(null);
    if (params.has('record')) setParams({}, { replace: true });
  };
  const canAssign = activeRole.permissions.tasksAssign;
  const assignees = [...new Set(tasks.map((task) => task.assignee))].sort();

  const kpis = useMemo(() => {
    const open = tasks.filter((t) => t.status !== 'Completed').length;
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const dueThisWeek = tasks.filter((t) => t.status !== 'Completed' && dueWithin(t.dueFullDate)).length;
    const overdue = tasks.filter(isTaskOverdue).length;
    return { open, inProgress, dueThisWeek, overdue };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.clientName.toLowerCase().includes(q) ||
        t.assignee.toLowerCase().includes(q);
      const matchesAssignee = assigneeFilter === 'ALL' || t.assignee === assigneeFilter;
      const matchesOverdue = !overdueOnly || isTaskOverdue(t);
      return matchesSearch && matchesAssignee && matchesOverdue;
    });
  }, [tasks, search, assigneeFilter, overdueOnly]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Tasks & Deadlines")}
        subtitle={t("Assign, prioritize, and track work across service teams.")}
        actions={canAssign && <PrimaryButton onClick={() => openModal('createTask')}>{t("Create Task")}</PrimaryButton>}
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="O"
          iconBg="bg-[#E6F4F2]"
          iconText="text-[#0F6B66]"
          label={t("Open tasks")}
          value={kpis.open}
          subtext={t("Across all teams")}
          subtextColor="text-[#0F6B66]"
        />
        <KpiCard
          code="I"
          iconBg="bg-[#E6F3F2]"
          iconText="text-[#146C66]"
          label={t("In progress")}
          value={kpis.inProgress}
          subtext={t("Currently being worked")}
          subtextColor="text-[#146C66]"
        />
        <KpiCard
          code="D"
          iconBg="bg-[#FDF4E3]"
          iconText="text-[#9A6314]"
          label={t("Due this week")}
          value={kpis.dueThisWeek}
          subtext={t("Upcoming deadlines")}
          subtextColor="text-[#9A6314]"
        />
        <KpiCard
          code="O"
          iconBg="bg-[#FCE9ED]"
          iconText="text-[#A42843]"
          label={t("Overdue")}
          value={kpis.overdue}
          subtext={t("Require attention")}
          subtextColor="text-[#A42843]"
          onClick={() => setOverdueOnly((prev) => !prev)}
        />
      </div>

      {/* Filter & View Switcher */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] p-3.5 shadow-[0_1px_2px_rgba(25,12,42,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t("Search tasks, clients, or employees...")}
            className="sm:w-72"
          />
          <FilterSelect
            value={assigneeFilter}
            onChange={setAssigneeFilter}
            options={[
              { value: 'ALL', label: 'All team members' },
              ...assignees.map((name) => ({ value: name, label: name })),
            ]}
            className="sm:w-48"
          />
          <button
            type="button"
            aria-pressed={overdueOnly}
            onClick={() => setOverdueOnly((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              overdueOnly
                ? 'bg-[#FCE9ED] border-[#F4C4CF] text-[#A42843]'
                : 'bg-white border-[#E5E1ED] text-[#5A5268] hover:bg-[#F8F7FA]'
            }`}
          >
            {overdueOnly ? t("Showing Overdue Only") : t("Overdue Only")}
          </button>
        </div>

        <div className="inline-flex items-center rounded-xl bg-[#F5F4F8] p-1 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              viewMode === 'board'
                ? 'bg-white text-[#1E1926] shadow-xs'
                : 'text-[#766E84] hover:text-[#1E1926]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> {t("Board")}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              viewMode === 'list'
                ? 'bg-white text-[#1E1926] shadow-xs'
                : 'text-[#766E84] hover:text-[#1E1926]'
            }`}
          >
            <List className="w-3.5 h-3.5" /> {t("Team List")}
          </button>
        </div>
      </div>

      {/* Kanban Board View */}
      {viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <section
                key={col.id}
                aria-label={t(col.label)}
                className={`task-board-column min-h-[420px] min-w-0 rounded-2xl border p-3.5 ${col.accent}`}
              >
                <div className="flex items-center justify-between px-1 pb-3">
                  <h3><StatusBadge label={col.label} className="py-1!" /></h3>
                  <span className="text-xs font-semibold text-[#766E84] tabular-nums">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#DDD7E8] py-8 text-center text-xs text-[#8E869C]">
                      {t("No tasks")}
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        onClick={() => setSelectedId(task.id)}
                        tabIndex={0}
                        role="button"
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSelectedId(task.id);
                          }
                        }}
                        className="bg-white rounded-2xl border border-[#ECE9F1] p-4 shadow-[0_1px_2px_rgba(25,12,42,0.03)] hover:border-[#D7CEE4] transition-all cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <StatusBadge label={task.priority} />
                          {task.reminderSentAt && (
                            <span className="text-[10px] font-semibold text-[#0F6B66]">
                              {t("Reminded")}
                            </span>
                          )}
                        </div>
                        <h4 className="text-[13.5px] font-bold text-[#1E1926] leading-snug">
                          {task.title}
                        </h4>
                        <p className="text-xs text-[#766E84] mt-1">{task.clientName}</p>

                        <div className="mt-4 pt-2.5 border-t border-[#F5F3F8] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <AvatarMonogram
                              initials={task.assigneeInitials}
                              bg="bg-[#F3ECF8]"
                              text="text-[#4F2170]"
                              size="sm"
                            />
                            <span className="text-xs text-[#5A5268] truncate">
                              {task.assignee}
                            </span>
                          </div>
                          <TaskDeadline task={task} compact className="items-end text-right" />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Team List View */
        <div className="bg-white rounded-2xl border border-[#ECE9F1] shadow-[0_1px_2px_rgba(25,12,42,0.03)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                  <th className="py-3.5 px-6">{t("Task")}</th>
                  <th className="py-3.5 px-4">{t("Client")}</th>
                  <th className="py-3.5 px-4">{t("Assigned Employee")}</th>
                  <th className="py-3.5 px-4">{t("Deadline")}</th>
                  <th className="py-3.5 px-4">{t("Priority")}</th>
                  <th className="py-3.5 px-4">{t("Status")}</th>
                  <th className="py-3.5 px-6 text-right">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5] text-sm">
                {filteredTasks.map((task) => (
                  <tr
                    key={task.id}
                    onClick={() => setSelectedId(task.id)}
                    className="hover:bg-[#FAF9FC] cursor-pointer"
                  >
                    <td className="py-3.5 px-6">
                      <p className="font-semibold text-[#1E1926]">{task.title}</p>
                      <p className="text-xs text-[#766E84]">{task.serviceName}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#3E374B]">{task.clientName}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <AvatarMonogram
                          initials={task.assigneeInitials}
                          size="sm"
                        />
                        <span className="text-xs text-[#3E374B]">{task.assignee}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4"><TaskDeadline task={task} /></td>
                    <td className="py-3.5 px-4"><StatusBadge label={task.priority} /></td>
                    <td className="py-3.5 px-4">
                      <StatusBadge label={task.status} actionLabel={task.title} onClick={(event) => {
                        event.stopPropagation();
                        setSelectedId(task.id);
                      }} />
                    </td>
                    <td
                      className="py-3.5 px-6 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canAssign && task.status !== 'Completed' && <button
                        type="button"
                        onClick={() => sendTaskReminder(task.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5" /> {t("Remind")}
                      </button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Task Detail Modal */}
      <Modal
        open={Boolean(selectedTask)}
        onClose={closeTask}
        title={selectedTask?.title || 'Task Detail'}
        subtitle={
          selectedTask
            ? `${selectedTask.clientName} • ${selectedTask.serviceName}`
            : ''
        }
      >
        {selectedTask && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 bg-[#F8F7FA] p-4 rounded-xl border border-[#ECE9F1] text-xs">
              <div>
                <p className="text-[#766E84]">{t("Assignee")}</p>
                <p className="font-semibold text-[#1E1926] mt-0.5">{selectedTask.assignee}</p>
              </div>
              <div>
                <p className="text-[#766E84]">{t("Deadline")}</p>
                <TaskDeadline task={selectedTask} className="mt-0.5" />
              </div>
              <div>
                <p className="text-[#766E84]">{t("Priority")}</p>
                <StatusBadge label={selectedTask.priority} className="mt-0.5" />
              </div>
              <div>
                <p className="text-[#766E84]">{t("Reminder Status")}</p>
                <p className="font-semibold text-[#1E1926] mt-0.5">
                  {selectedTask.reminderSentAt
                    ? t`Sent ${formatDate(selectedTask.reminderSentAt)}`
                    : t("Not sent yet")}
                </p>
              </div>
            </div>

            <div className="text-xs text-[#4E465C]">
              <p className="font-semibold text-[#1E1926] mb-1">{t("Instructions & Notes")}</p>
              <p>{selectedTask.notes || t("No additional notes.")}</p>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#1E1926] mb-2">{t("Update Task Status")}</p>
              <div className="flex flex-wrap gap-2">
                {COLUMNS.map((col) => (
                  <StatusChoice
                    key={col.id}
                    label={col.label}
                    selected={selectedTask.status === col.id}
                    disabled={saving}
                    onClick={() => updateTask(selectedTask.id, { status: col.id })}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 justify-end items-center pt-3 border-t border-[#ECE9F1]">
              {canAssign && selectedTask.status !== 'Completed' && (
                <SecondaryButton onClick={() => sendTaskReminder(selectedTask.id)}>
                  <Bell className="w-3.5 h-3.5" /> {t("Send deadline reminder")}
                </SecondaryButton>
              )}
              {canAssign && <SecondaryButton onClick={() => {
                closeTask();
                openModal('editTask', { task: selectedTask });
              }}>{t("Edit task")}</SecondaryButton>}
              <PrimaryButton onClick={closeTask}>{t("Done")}</PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
