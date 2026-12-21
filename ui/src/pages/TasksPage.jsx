import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { dateKey, dueWithin } from '../lib/dates';
import { Bell, GripVertical, LayoutGrid, List } from 'lucide-react';
import { useTaskDrag } from './useTaskDrag';
import TaskReportPanel from './TaskReportPanel';
import TransferMenu from '../components/transfer/TransferMenu';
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

// How many cards each board column shows before "Show more"; remembered per browser.
const LIMIT_KEY = 'helot-task-board-limit';
const LIMITS = ['5', '10', '20', '50', 'all'];
const savedLimit = () => {
  try {
    const value = localStorage.getItem(LIMIT_KEY);
    return LIMITS.includes(value) ? value : '10';
  } catch {
    return '10';
  }
};
// Open work shows the nearest deadline first; Completed shows the latest deadline first.
const byDeadline = (status) => (a, b) => {
  const order = (dateKey(a.dueFullDate) || '9999-12-31').localeCompare(dateKey(b.dueFullDate) || '9999-12-31');
  return status === 'Completed' ? -order : order;
};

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
  const { tasks: savedTasks, activeRole, activeUser, openModal, updateTask, moveTask, sendTaskReminder, saving, photoByName } = useCrm();
  // A dropped card shows in its new column while the server saves the move.
  const [moving, setMoving] = useState(null);
  const tasks = useMemo(
    () => savedTasks.map((task) => (task.id === moving?.id ? { ...task, status: moving.status } : task)),
    [savedTasks, moving],
  );

  const [viewMode, setViewMode] = useState('board');
  const [cardLimit, setCardLimit] = useState(savedLimit);
  const [expanded, setExpanded] = useState(() => new Set());
  // Cards moved on this page stay visible even when their new column is past its limit.
  const [moved, setMoved] = useState(() => new Set());
  const chooseLimit = (value) => {
    setCardLimit(value);
    setExpanded(new Set());
    try { localStorage.setItem(LIMIT_KEY, value); } catch { /* Private browsing keeps the choice for this visit. */ }
  };
  const toggleColumn = (id) => setExpanded((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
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
  const canExport = activeRole.permissions.reportsExport;
  // Agents can move only their own tasks; people who assign work can move any task.
  const canMove = (task) => canAssign || task.assignee === activeUser.name;
  const move = async (id, status) => {
    if (saving) return;
    setMoved((previous) => new Set(previous).add(id));
    setMoving({ id, status });
    try {
      await moveTask(id, status);
    } finally {
      setMoving(null);
    }
  };
  const { drag, start: startDrag, consumeClick } = useTaskDrag(move);
  const columnIndex = (status) => COLUMNS.findIndex((col) => col.id === status);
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
        title={t("Tasks")}
        subtitle={t(canAssign
          ? "Your team’s work and deadlines. Drag a card to change its status."
          : "Work given to you. Drag a card to change its status.")}
        actions={(canExport || canAssign) && (
          <>
            <TransferMenu kind="tasks" data={filteredTasks} note={t('Exports the rows that match the current search and filters.')}
              canExport={canExport} canImport={canAssign} />
            {canAssign && <PrimaryButton onClick={() => openModal('createTask')}>{t("New task")}</PrimaryButton>}
          </>
        )}
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="O"
          iconBg="bg-[#E6F4F2]"
          iconText="text-[#0F6B66]"
          label={t("Open tasks")}
          value={kpis.open}
          subtext={t(canAssign ? "Across all teams" : "Assigned to you")}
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
            placeholder={t(canAssign ? "Search tasks, clients, or employees..." : "Search tasks or clients...")}
            className="sm:w-72"
          />
          {/* Agents load only their own tasks, so a team filter would offer one name. */}
          {canAssign && (
            <FilterSelect
              value={assigneeFilter}
              onChange={setAssigneeFilter}
              options={[
                { value: 'ALL', label: 'All team members' },
                ...assignees.map((name) => ({ value: name, label: name })),
              ]}
              className="sm:w-48"
            />
          )}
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
            {overdueOnly ? t("Showing overdue only") : t("Overdue only")}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
        {viewMode === 'board' && (
          <FilterSelect
            label="Cards per column"
            value={cardLimit}
            onChange={chooseLimit}
            options={LIMITS.map((value) => ({ value, label: value === 'all' ? 'Show all cards' : t`Show ${value} per column` }))}
            className="w-48"
          />
        )}
        <div className="inline-flex items-center rounded-xl bg-[#F5F4F8] p-1">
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
            <List className="w-3.5 h-3.5" /> {t(canAssign ? "Team List" : "List")}
          </button>
        </div>
        </div>
      </div>

      <SelectableList rows={filteredTasks} kind="tasks" describe={r => [r.title, r.clientName, t(r.status)].filter(Boolean).join(' · ')}>
        {/* Kanban Board View */}
        <p id="task-move-hint" className="sr-only">
          {t("Drag the card to another column, or press Shift with the left or right arrow key to move it.")}
        </p>
        {drag && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-50 rotate-2 rounded-2xl border border-[#D7CEE4] bg-white p-4 shadow-[0_18px_40px_rgba(25,12,42,0.22)]"
            style={{ left: drag.x - drag.offsetX, top: drag.y - drag.offsetY, width: drag.width }}
          >
            <p className="text-[13.5px] font-bold text-[#1E1926] leading-snug">{drag.title}</p>
            <p className="text-xs text-[#766E84] mt-1">{drag.clientName}</p>
            {drag.over && drag.over !== drag.status && (
              <p className="mt-2 text-[11px] font-semibold text-[#4F2170]">{t`Move to ${t(drag.over)}`}</p>
            )}
          </div>
        )}
        {viewMode === 'board' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.id).sort(byDeadline(col.id));
              const showAll = cardLimit === 'all' || expanded.has(col.id);
              const shown = showAll ? colTasks : colTasks.filter((task, index) => index < Number(cardLimit) || moved.has(task.id));
              const hidden = colTasks.length - shown.length;
              return (
                <section
                  key={col.id}
                  aria-label={t(col.label)}
                  data-task-column={col.id}
                  className={`task-board-column min-h-[420px] min-w-0 rounded-2xl border p-3.5 transition-shadow ${col.accent} ${
                    drag && drag.over === col.id && drag.status !== col.id ? 'task-board-drop ring-2 ring-[#6A3A8C]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between px-1 pb-3">
                    <h3><StatusBadge label={col.label} className="py-1!" /></h3>
                    <span className="text-xs font-semibold text-[#766E84] tabular-nums">
                      {hidden > 0 ? t`${shown.length} of ${colTasks.length}` : colTasks.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {colTasks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#DDD7E8] py-8 text-center text-xs text-[#8E869C]">
                        {drag && drag.status !== col.id ? t("Drop a task here") : t("No tasks")}
                      </div>
                    ) : (
                      shown.map((task) => (
                        <div
                          key={task.id}
                          onClick={() => { if (!consumeClick()) setSelectedId(task.id); }}
                          onPointerDown={canMove(task) ? (event) => startDrag(event, task) : undefined}
                          onContextMenu={canMove(task) ? (event) => { if (event.nativeEvent.pointerType !== 'mouse') event.preventDefault(); } : undefined}
                          tabIndex={0}
                          role="button"
                          aria-describedby={canMove(task) ? 'task-move-hint' : undefined}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setSelectedId(task.id);
                            }
                            const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
                            if (step && event.shiftKey && canMove(task)) {
                              event.preventDefault();
                              const next = COLUMNS[columnIndex(task.status) + step];
                              if (next) move(task.id, next.id);
                            }
                          }}
                          className={`task-card bg-white rounded-2xl border border-[#ECE9F1] p-4 shadow-[0_1px_2px_rgba(25,12,42,0.03)] hover:border-[#D7CEE4] transition-all select-none ${
                            canMove(task) ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                          } ${drag?.id === task.id ? 'opacity-40' : ''} ${moving?.id === task.id ? 'animate-pulse' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className="flex items-center gap-1.5">
                              <RowCheck row={task} />
                              {canMove(task) && <GripVertical className="w-3.5 h-3.5 text-[#8E869C]" aria-hidden="true" />}
                              <StatusBadge label={task.priority} />
                            </span>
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
                                src={photoByName[task.assignee]}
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
                    {(hidden > 0 || (expanded.has(col.id) && colTasks.length > Number(cardLimit))) && (
                      <button
                        type="button"
                        onClick={() => toggleColumn(col.id)}
                        aria-expanded={showAll}
                        className="w-full rounded-xl border border-dashed border-[#D7CEE4] py-2.5 text-xs font-semibold text-[#4F2170] hover:bg-white/70 cursor-pointer"
                      >
                        {hidden > 0 ? t`Show ${hidden} more` : t('Show fewer')}
                      </button>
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
                    <th scope="col" className="w-9" aria-label={t('Select')} />
                    <th className="py-3.5 pl-4 pr-3 sm:px-6">{t("Task")}</th>
                    <th className="hidden md:table-cell py-3.5 px-4">{t("Client")}</th>
                    {canAssign && <th className="hidden lg:table-cell py-3.5 px-4">{t("Assigned Employee")}</th>}
                    <th className="py-3.5 px-3 sm:px-4">{t("Deadline")}</th>
                    <th className="hidden lg:table-cell py-3.5 px-4">{t("Priority")}</th>
                    <th className="py-3.5 pl-3 pr-4 sm:px-4">{t("Status")}</th>
                    {canAssign && <th className="hidden sm:table-cell py-3.5 px-6 text-right">{t("Actions")}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF5] text-sm">
                  {filteredTasks.map((task) => (
                    <tr
                      key={task.id}
                      onClick={() => setSelectedId(task.id)}
                      className="hover:bg-[#FAF9FC] cursor-pointer"
                    >
                      <td className="w-9 pl-4"><RowCheck row={task} /></td>
                      <td className="py-3.5 pl-4 pr-3 sm:px-6">
                        <p className="font-semibold text-[#1E1926]">{task.title}</p>
                        <p className="text-xs text-[#766E84]">{task.serviceName}</p>
                        <p className="text-xs text-[#766E84] md:hidden">{task.clientName}</p>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-xs text-[#3E374B]">{task.clientName}</td>
                      {canAssign && <td className="hidden lg:table-cell py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <AvatarMonogram
                            initials={task.assigneeInitials}
                                src={photoByName[task.assignee]}
                            size="sm"
                          />
                          <span className="text-xs text-[#3E374B]">{task.assignee}</span>
                        </div>
                      </td>}
                      <td className="py-3.5 px-3 sm:px-4"><TaskDeadline task={task} /></td>
                      <td className="hidden lg:table-cell py-3.5 px-4"><StatusBadge label={task.priority} /></td>
                      <td className="py-3.5 pl-3 pr-4 sm:px-4">
                        <StatusBadge label={task.status} actionLabel={task.title} onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(task.id);
                        }} />
                      </td>
                      {canAssign && <td
                        className="hidden sm:table-cell py-3.5 px-6 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {task.status !== 'Completed' && <button
                          type="button"
                          onClick={() => sendTaskReminder(task.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
                        >
                          <Bell className="w-3.5 h-3.5" /> {t("Remind")}
                        </button>}
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SelectableList>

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
              <p className="text-xs font-semibold text-[#1E1926] mb-2">{t("Change status")}</p>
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

            {selectedTask.status === 'Completed' && selectedTask.clientId && canMove(selectedTask) && <TaskReportPanel key={selectedTask.id} task={selectedTask} />}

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
