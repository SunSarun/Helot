import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { dateKey, dueWithin } from '../lib/dates';
import { AlarmClock, Bell, CalendarClock, GripVertical, LayoutGrid, List, ListTodo, Timer } from 'lucide-react';
import { useTaskDrag } from './useTaskDrag';
import TaskReportPanel from './TaskReportPanel';
import TransferMenu from '../components/transfer/TransferMenu';
import { useCrm } from '../context/CrmContext';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  KpiRow,
  SearchInput,
  FilterSelect,
  StatusBadge,
  StatusChoice,
  AvatarMonogram,
  Modal,
  Card,
  Toolbar,
} from '../components/ui/Primitives';

const COLUMNS = [
  { id: 'Not Started', label: 'Not Started', accent: 'text-muted' },
  { id: 'In Progress', label: 'In Progress', accent: 'text-teal' },
  { id: 'Review', label: 'Review', accent: 'text-warning' },
  { id: 'Completed', label: 'Completed', accent: 'text-success' },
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
  const { t, formatDate } = useLanguage();
  const overdue = isTaskOverdue(task);
  const dueSoon = task.status !== 'Completed' && !overdue && dueWithin(task.dueFullDate);
  const date = formatDate(task.dueFullDate, !compact, compact ? task.dueDate : task.dueFullDate);
  // On a board card the date is one chip, coloured by how close it is, so the card keeps one line for it.
  if (compact) {
    const tone = overdue ? 'bg-danger-soft text-danger' : dueSoon ? 'bg-warning-soft text-warning' : 'text-body';
    return (
      <span title={overdue ? t('Overdue') : dueSoon ? t('Due this week') : undefined}
        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${tone} ${className}`}>
        <CalendarClock size={12} aria-hidden="true" />
        {date}
        {(overdue || dueSoon) && <span className="sr-only"> · {t(overdue ? 'Overdue' : 'Due this week')}</span>}
      </span>
    );
  }
  return (
    <div className={`flex min-w-0 flex-col items-start gap-1 ${className}`}>
      <span className={`whitespace-nowrap text-sm tabular-nums ${overdue ? 'font-semibold text-danger' : dueSoon ? 'font-semibold text-warning' : 'text-body'}`}>
        {date}
      </span>
      {overdue && <StatusBadge label="Overdue" />}
      {dueSoon && <StatusBadge label="Due this week" variant="Pending" />}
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

      <KpiRow>
        <KpiCard
          icon={ListTodo}
          label={t("Open tasks")}
          value={kpis.open}
          subtext={t(canAssign ? "Across all teams" : "Assigned to you")}
        />
        <KpiCard
          icon={Timer}
          iconBg="bg-teal-soft"
          iconText="text-teal"
          label={t("In progress")}
          value={kpis.inProgress}
          subtext={t("Currently being worked")}
          subtextColor="text-teal"
        />
        <KpiCard
          icon={CalendarClock}
          iconBg="bg-warning-soft"
          iconText="text-warning"
          label={t("Due this week")}
          value={kpis.dueThisWeek}
          subtext={t("Upcoming deadlines")}
          subtextColor="text-warning"
        />
        <KpiCard
          icon={AlarmClock}
          iconBg="bg-danger-soft"
          iconText="text-danger"
          label={t("Overdue")}
          value={kpis.overdue}
          subtext={t("Require attention")}
          subtextColor="text-danger"
          onClick={() => setOverdueOnly((prev) => !prev)}
        />
      </KpiRow>

      <SelectableList rows={filteredTasks} kind="tasks" describe={r => [r.title, r.clientName, t(r.status)].filter(Boolean).join(' · ')}>
        <Card>
          <Toolbar bordered={false}>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t(canAssign ? "Search tasks, clients, or employees..." : "Search tasks or clients...")}
              className="sm:w-64"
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
                className="sm:w-44"
              />
            )}
            <button
              type="button"
              aria-pressed={overdueOnly}
              onClick={() => setOverdueOnly((prev) => !prev)}
              className={`h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                overdueOnly
                  ? 'border-danger-line bg-danger-soft text-danger'
                  : 'border-line bg-field text-body hover:border-line-strong'
              }`}
            >
              {t("Overdue only")}
            </button>
            <div className="flex flex-wrap items-center gap-2.5 sm:ml-auto">
              {viewMode === 'board' && (
                <>
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 px-1 text-sm text-body">
                    <SelectAllCheck />
                    {t("Select all")}
                  </label>
                  <FilterSelect
                    label="Cards per column"
                    value={cardLimit}
                    onChange={chooseLimit}
                    options={LIMITS.map((value) => ({ value, label: value === 'all' ? 'Show all cards' : t`Show ${value} per column` }))}
                    className="w-48"
                  />
                </>
              )}
              <div role="group" aria-label={t("View")} className="inline-flex h-10 items-center rounded-lg bg-tint p-1">
                {[['board', LayoutGrid, 'Board'], ['list', List, 'List']].map(([mode, Icon, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={viewMode === mode}
                    onClick={() => setViewMode(mode)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium cursor-pointer transition-colors ${
                      viewMode === mode ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" /> {t(label)}
                  </button>
                ))}
              </div>
            </div>
          </Toolbar>
        </Card>

        {/* Kanban Board View */}
        <p id="task-move-hint" className="sr-only">
          {t("Drag the card to another column, or press Shift with the left or right arrow key to move it.")}
        </p>
        {drag && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-50 rotate-2 rounded-2xl border border-line-strong bg-surface p-4 shadow-[0_18px_40px_rgba(25,12,42,0.22)]"
            style={{ left: drag.x - drag.offsetX, top: drag.y - drag.offsetY, width: drag.width }}
          >
            <p className="text-[13.5px] font-bold text-ink leading-snug">{drag.title}</p>
            <p className="text-xs text-muted mt-1">{drag.clientName}</p>
            {drag.over && drag.over !== drag.status && (
              <p className="mt-2 text-[11px] font-semibold text-brand-text">{t`Move to ${t(drag.over)}`}</p>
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
                  className={`task-board-column min-h-[420px] min-w-0 rounded-2xl border border-line-soft bg-tint p-3 transition-shadow ${
                    drag && drag.over === col.id && drag.status !== col.id ? 'task-board-drop ring-2 ring-focus' : ''
                  }`}
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 pt-1">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span className={`size-2 rounded-full bg-current ${col.accent}`} aria-hidden="true" />
                      {t(col.label)}
                    </h3>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-muted tabular-nums">
                      {hidden > 0 ? t`${shown.length} of ${colTasks.length}` : colTasks.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {colTasks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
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
                          className={`task-card select-none rounded-xl border border-line bg-surface p-3.5 shadow-card transition-colors hover:border-line-strong ${
                            canMove(task) ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                          } ${drag?.id === task.id ? 'opacity-40' : ''} ${moving?.id === task.id ? 'animate-pulse' : ''}`}
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5">
                              <RowCheck row={task} />
                              {canMove(task) && <GripVertical className="w-3.5 h-3.5 text-faint" aria-hidden="true" />}
                              <StatusBadge label={task.priority} />
                            </span>
                            {task.reminderSentAt && (
                              <span className="text-[10px] font-semibold text-teal">
                                {t("Reminded")}
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-semibold leading-snug text-ink">
                            {task.title}
                          </h4>
                          <p className="mt-0.5 text-xs text-muted">{task.clientName}</p>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line-soft pt-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <AvatarMonogram
                                initials={task.assigneeInitials}
                                src={photoByName[task.assignee]}
                                bg="bg-brand-soft"
                                text="text-brand-text"
                                size="sm"
                              />
                              <span className="text-xs text-body truncate">
                                {task.assignee}
                              </span>
                            </div>
                            <TaskDeadline task={task} compact />
                          </div>
                        </div>
                      ))
                    )}
                    {(hidden > 0 || (expanded.has(col.id) && colTasks.length > Number(cardLimit))) && (
                      <button
                        type="button"
                        onClick={() => toggleColumn(col.id)}
                        aria-expanded={showAll}
                        className="w-full rounded-xl border border-dashed border-line-strong py-2.5 text-xs font-semibold text-brand-text hover:bg-surface/70 cursor-pointer"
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
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="cell-check"><SelectAllCheck /></th>
                    <th scope="col">{t("Task")}</th>
                    <th scope="col" className="hidden md:table-cell">{t("Client")}</th>
                    {canAssign && <th scope="col" className="hidden lg:table-cell">{t("Assignee")}</th>}
                    <th scope="col">{t("Deadline")}</th>
                    <th scope="col" className="hidden lg:table-cell">{t("Priority")}</th>
                    <th scope="col">{t("Status")}</th>
                    {canAssign && <th scope="col" className="cell-actions hidden sm:table-cell"><span className="sr-only">{t("Actions")}</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.length === 0 && (
                    <tr><td colSpan={8} className="py-12 text-center text-sm text-muted">{t("No tasks")}</td></tr>
                  )}
                  {filteredTasks.map((task) => (
                    <tr
                      key={task.id}
                      onClick={() => setSelectedId(task.id)}
                      className="cursor-pointer"
                    >
                      <td className="cell-check"><RowCheck row={task} /></td>
                      <td>
                        <p className="font-semibold text-ink">{task.title}</p>
                        <p className="text-xs text-muted">{t(task.serviceName)}</p>
                        <p className="text-xs text-muted md:hidden">{task.clientName}</p>
                      </td>
                      <td className="hidden md:table-cell">{task.clientName}</td>
                      {canAssign && <td className="hidden lg:table-cell">
                        <div className="flex items-center gap-2">
                          <AvatarMonogram
                            initials={task.assigneeInitials}
                            src={photoByName[task.assignee]}
                            size="sm"
                          />
                          <span className="whitespace-nowrap">{task.assignee}</span>
                        </div>
                      </td>}
                      <td><TaskDeadline task={task} /></td>
                      <td className="hidden lg:table-cell"><StatusBadge label={task.priority} /></td>
                      <td>
                        <StatusBadge label={task.status} actionLabel={task.title} onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(task.id);
                        }} />
                      </td>
                      {canAssign && <td
                        className="cell-actions hidden sm:table-cell"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {task.status !== 'Completed' && <button
                          type="button"
                          onClick={() => sendTaskReminder(task.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer"
                        >
                          <Bell className="size-3.5" aria-hidden="true" /> {t("Remind")}
                        </button>}
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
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
            <div className="grid grid-cols-2 gap-3 bg-canvas p-4 rounded-xl border border-line text-xs">
              <div>
                <p className="text-muted">{t("Assignee")}</p>
                <p className="font-semibold text-ink mt-0.5">{selectedTask.assignee}</p>
              </div>
              <div>
                <p className="text-muted">{t("Deadline")}</p>
                <TaskDeadline task={selectedTask} className="mt-0.5" />
              </div>
              <div>
                <p className="text-muted">{t("Priority")}</p>
                <StatusBadge label={selectedTask.priority} className="mt-0.5" />
              </div>
              <div>
                <p className="text-muted">{t("Reminder")}</p>
                <p className="font-semibold text-ink mt-0.5">
                  {selectedTask.reminderSentAt
                    ? t`Sent ${formatDate(selectedTask.reminderSentAt)}`
                    : t("Not sent yet")}
                </p>
              </div>
            </div>

            <div className="text-xs text-body">
              <p className="font-semibold text-ink mb-1">{t("Instructions & Notes")}</p>
              <p>{selectedTask.notes || t("No additional notes.")}</p>
            </div>

            <div>
              <p className="text-xs font-semibold text-ink mb-2">{t("Change status")}</p>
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

            <div className="flex flex-wrap gap-2 justify-end items-center pt-3 border-t border-line">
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
