import React, { useCallback, useState, useMemo, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  CheckSquare,
  Square,
  Plus,
  Trash as Trash2,
  PencilSimple as Edit3,
  CalendarBlank as Calendar,
  Clock,
  CheckCircle as CheckCircle2,
  Link as LinkIcon,
  X,
  ArrowLeft,
  CaretDown,
  FunnelSimple,
  CaretUp,
  Money,
} from '@phosphor-icons/react';
import { QuickNote, TaskPriority, TaskUrl, Subtask } from '../../types';
import { formatMinutesToHours } from '../../utils/timeBudget';
import { taskPeriods, formatPeriodMinutes, addMonthsInclusive, type TaskPeriod } from '../../utils/taskPeriod';
import type { TaskViewState } from './useTaskView';
import { defaultTaskSortDirection, projectTaskList, selectTaskRows, taskDeadlineBadge, taskFilterTabs, taskSortOptions, taskTabCount, type FilterTab, type TaskRow, type TaskSort, type TaskSortDirection } from './taskListProjection';
import { staggerContainerVariants } from '../../utils/motion';
import { SwipeTaskRow } from './SwipeTaskRow';
import { createPortal } from 'react-dom';
import { SafeDescription } from '../Common/SafeDescription';
import { TaskLinks } from './TaskLinks';
import { TaskEditorDialog } from './TaskEditorDialog';
import { EstimatedDurationPicker } from '../Common/EstimatedDurationPicker';
import { completeChecklistEstimate, deadlineValidationError, appendPendingUrl, appendPendingSubtask, taskPlanningWarnings, taskDeletionWarning, findDuplicateTask, activeTaskCommitment } from './taskPlanning';
import type { CastleEconomy } from '../../utils/castleEconomy';
import { formatLocalYMD, projectDeadlineEditor } from './taskDeadlineEditor';
import type { TaskDialogTrigger } from './TaskDialog';
import type { TaskAction } from '../../utils/taskCompletion';
import { formatTaskCashEstimate } from '../../utils/taskCashEstimate';
import type { QuickTaskDraft } from '../Modals/QuickAddTaskModal';
import { collectLooseEnds } from '../Dashboard/focusPlan';

function TaskSortControl({ value, direction, onChange, onDirectionToggle, className = '' }: {
  value: TaskSort;
  direction: TaskSortDirection;
  onChange: (value: TaskSort) => void;
  onDirectionToggle: () => void;
  className?: string;
}) {
  const sortLabel = value === 'reward' ? 'Reward' : value === 'deadline' ? 'Deadline' : 'Duration';
  const directionLabel = value === 'reward'
    ? direction === 'asc' ? 'low to high' : 'high to low'
    : value === 'deadline'
      ? direction === 'asc' ? 'soonest to latest' : 'latest to soonest'
      : direction === 'asc' ? 'shortest to longest' : 'longest to shortest';
  const directionDescription = value === 'default'
    ? 'Choose Reward, Deadline, or Duration to set a sort direction.'
    : `${sortLabel}: ${directionLabel}. Click to reverse.`;

  return <div className={`task-sort-control ${className}`}>
    <span aria-hidden="true">Sort</span>
    <select aria-label="Sort visible tasks" value={value}
      onChange={event => onChange(event.target.value as TaskSort)}>
      {taskSortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <button type="button" className="task-sort-direction" disabled={value === 'default'}
      aria-label={directionDescription} title={directionDescription} onClick={onDirectionToggle}>
      {direction === 'asc' ? <CaretUp aria-hidden="true" /> : <CaretDown aria-hidden="true" />}
    </button>
  </div>;
}

export interface TaskManagementScreenProps {
  notes: QuickNote[];
  view: TaskViewState;
  now: Date;
  castleActive?: boolean;
  castleEconomy?: CastleEconomy;
  availableMinutes?: number;
  createTaskRequested: boolean;
  initialDraft?: QuickTaskDraft;
  onTaskSaved?: (id: string) => void;
  requestedFormTrigger?: TaskDialogTrigger | null;
  onCreateTaskOpened: () => void;
  onUpdateNotes: (update: (notes: QuickNote[]) => QuickNote[]) => void;
  onViewTask: (taskId: string, trigger: TaskDialogTrigger | null) => void;
  onBackToDashboard?: () => void;
  initialTaskId?: string | null;
  onInitialTaskOpened?: () => void;
  onTaskAction: (taskId: string, action: TaskAction) => void;
}

export const TaskManagementScreen: React.FC<TaskManagementScreenProps> = ({
  notes,
  view,
  now,
  castleActive,
  castleEconomy,
  availableMinutes,
  createTaskRequested,
  initialDraft,
  onTaskSaved,
  requestedFormTrigger = null,
  onCreateTaskOpened,
  onUpdateNotes,
  onViewTask,
  onBackToDashboard,
  initialTaskId,
  onInitialTaskOpened,
  onTaskAction,
}) => {
  // Filters & State
  const [activeTab, setActiveTab] = useState<FilterTab>('All');
  const [taskSort, setTaskSort] = useState<TaskSort>('default');
  const [taskSortDirection, setTaskSortDirection] = useState<TaskSortDirection>('asc');
  const handleTaskSortChange = (sort: TaskSort) => {
    setTaskSort(sort);
    setTaskSortDirection(defaultTaskSortDirection(sort));
  };
  const toggleTaskSortDirection = () => setTaskSortDirection(direction => direction === 'asc' ? 'desc' : 'asc');
  const undatedCount = useMemo(() => collectLooseEnds(notes, now).undated, [notes, now]);
  const [openFilter, setOpenFilter] = useState(false);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const [showCompletedInAll, setShowCompletedInAll] = useState(true);
  const [expandedChecklists, setExpandedChecklists] = useState<Record<string, boolean>>({});
  const { period, setPeriod, customRange, setCustomRange, baseRange, defaultEndInclusive,
    range, rangeError, periodNotes, periodLoad, periodBuffer, hasPeriodBudget } = view;
  // Modal / Form state for Add / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const originalDeadline = useRef<string | undefined>(undefined);
  const initialForm = useRef('');
  const submitting = useRef(false);
  const [formError, setFormError] = useState('');
  const formTrigger = useRef<TaskDialogTrigger | null>(null);
  const tasksHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!openFilter) return;
    const closeOutsideFilter = (event: Event) => {
      if (!filterTriggerRef.current?.parentElement?.contains(event.target as Node)) setOpenFilter(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenFilter(false);
        filterTriggerRef.current?.focus();
      }
    };
    const closeOnResize = () => setOpenFilter(false);
    window.addEventListener('resize', closeOnResize);
    document.addEventListener('focusin', closeOutsideFilter);
    document.addEventListener('pointerdown', closeOutsideFilter);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', closeOnResize);
      document.removeEventListener('focusin', closeOutsideFilter);
      document.removeEventListener('pointerdown', closeOutsideFilter);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openFilter]);

  // Form Fields
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDuration, setFormDuration] = useState<number>(30);
  const [formPriority, setFormPriority] = useState<TaskPriority>('medium');
  const [formDeadline, setFormDeadline] = useState('');
  
  // Attached URLs form state
  const [formUrls, setFormUrls] = useState<TaskUrl[]>([]);
  const [urlTitleInput, setUrlTitleInput] = useState('');
  const [urlAddressInput, setUrlAddressInput] = useState('');
  const [urlError, setUrlError] = useState('');

  // Subtasks form state
  const [formSubtasks, setFormSubtasks] = useState<Subtask[]>([]);
  const [subtaskInput, setSubtaskInput] = useState('');
  const [subtaskDurationInput, setSubtaskDurationInput] = useState('');
  const subtaskTotalMinutes = completeChecklistEstimate(formSubtasks);
  const formSnapshot = () => JSON.stringify([formTitle.trim(), formDescription.trim(), formDuration, formPriority, formDeadline, formUrls, formSubtasks, urlTitleInput.trim(), urlAddressInput.trim(), subtaskInput.trim(), subtaskDurationInput.trim()]);
  const requestCloseForm = () => {
    if (formSnapshot() === initialForm.current || window.confirm('Discard your unsaved task changes?')) setIsFormOpen(false);
  };
  const formDeadlineError = deadlineValidationError(formDeadline, now, editingTaskId ? originalDeadline.current : undefined);
  const pendingChecklist = subtaskInput.trim() ? [...formSubtasks, { id: 'pending', text: subtaskInput, isDone: false, durationMinutes: Number(subtaskDurationInput) || undefined }] : formSubtasks;
  const planningWarnings = taskPlanningWarnings({ text: formTitle, deadline: formDeadline || undefined, durationMinutes: completeChecklistEstimate(pendingChecklist) ?? formDuration }, notes, now, availableMinutes, editingTaskId);
  const editingCommitment = editingTaskId ? activeTaskCommitment(editingTaskId, castleEconomy, now) : undefined;
  const duplicateTask = findDuplicateTask({ text: formTitle, deadline: formDeadline || undefined }, notes, now, editingTaskId);

  // Quick stats
  const loadSummary = periodLoad;
  const totalCompleted = periodLoad.completedCount;

  // Deadline & Date Helpers
  // Add calendar days to a local-midnight Date without UTC parsing.
  const addDaysLocal = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  // Parse a date-input value into a local-midnight Date without UTC parsing or rollover.
  // Returns null for empty/invalid input so callers can reset to the default range instead of showing NaN.
  const parseLocalDateValue = (s: string): Date | null => {
    if (!s) return null;
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!parts) return null;
    const y = +parts[1];
    const m = +parts[2];
    const d = +parts[3];
    const date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
    return date;
  };

  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // DD-MMM-YY (e.g. 01-Nov-26), not locale-dependent so the format is stable across browsers.
  const formatDDMMMYY = (d: Date) => `${String(d.getDate()).padStart(2, '0')}-${MONTH_NAMES[d.getMonth()]}-${String(d.getFullYear() % 100).padStart(2, '0')}`;

  const triggerPicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
      } else {
        input.focus();
      }
    } catch {
      input.focus();
    }
  };

  const handleTodayDateChange = (value: string) => {
    const selected = parseLocalDateValue(value);
    if (!selected) { setCustomRange(null); return; }
    setCustomRange({ start: selected, end: selected });
  };
  const handleDateStartChange = (value: string) => {
    const selected = parseLocalDateValue(value);
    if (!selected) { setCustomRange(null); return; }
    const end = period === 'Today' ? selected : period === 'Weekly' ? addDaysLocal(selected, 6) : addMonthsInclusive(selected, 1);
    setCustomRange({ start: selected, end });
  };
  const handleDateEndChange = (value: string) => {
    const selected = parseLocalDateValue(value);
    if (!selected) { setCustomRange(null); return; }
    setCustomRange((prev) => ({ start: prev?.start ?? baseRange.start, end: selected }));
  };

  const todayYMD = formatLocalYMD(now);
  const tomorrowYMD = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    return formatLocalYMD(d);
  }, [todayYMD]);

  const deadlineFields = projectDeadlineEditor(formDeadline, now);
  const handleDeadlineDateChange = (date: string) => { setFormDeadline(deadlineFields.withDate(date)); setFormError(''); };
  const handleDeadlineTimeChange = (time: string) => { setFormDeadline(deadlineFields.withTime(time)); setFormError(''); };

  // Open Task Creation
  const handleOpenCreateForm = useCallback((trigger: TaskDialogTrigger | null, draft?: QuickTaskDraft) => {
    formTrigger.current = trigger;
    setEditingTaskId(null);
    setFormTitle(draft?.text ?? '');
    setFormDescription('');
    setFormDuration(draft?.durationMinutes ?? 30);
    setFormPriority(draft?.priority ?? 'medium');
    setFormDeadline(draft?.deadline ?? '');
    setFormUrls([]);
    setFormSubtasks([]);
    setUrlTitleInput('');
    setUrlAddressInput('');
    setUrlError('');
    setSubtaskInput('');
    setSubtaskDurationInput('');
    originalDeadline.current = undefined;
    submitting.current = false;
    setFormError('');
    initialForm.current = JSON.stringify(['', '', 30, 'medium', '', [], [], '', '', '', '']);
    setIsFormOpen(true);
  }, []);

  useEffect(() => {
    if (!createTaskRequested) return;
    handleOpenCreateForm(requestedFormTrigger, initialDraft);
    onCreateTaskOpened();
  }, [createTaskRequested, handleOpenCreateForm, onCreateTaskOpened, requestedFormTrigger, initialDraft]);

  // Open Task Edit
  const handleOpenEditForm = (task: QuickNote, trigger: TaskDialogTrigger | null) => {
    formTrigger.current = trigger;
    setEditingTaskId(task.id);
    setFormTitle(task.text);
    setFormDescription(task.description || '');
    setFormDuration(task.durationMinutes || 30);
    setFormPriority(task.priority || 'medium');
    setFormDeadline(task.deadline || '');
    setFormUrls(task.attachedUrls ? [...task.attachedUrls] : []);
    setFormSubtasks(task.subtasks ? [...task.subtasks] : []);
    setUrlTitleInput('');
    setUrlAddressInput('');
    setUrlError('');
    setSubtaskInput('');
    setSubtaskDurationInput('');
    originalDeadline.current = task.deadline;
    submitting.current = false;
    setFormError('');
    initialForm.current = JSON.stringify([task.text.trim(), task.description?.trim() || '', task.durationMinutes || 30, task.priority || 'medium', task.deadline || '', task.attachedUrls || [], task.subtasks || [], '', '', '', '']);
    setIsFormOpen(true);
  };

  // Automatically open the edit modal when initialTaskId is provided and matches a task
  const openedInitialTaskIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (initialTaskId && initialTaskId !== openedInitialTaskIdRef.current) {
      const taskToEdit = notes.find((n) => n.id === initialTaskId);
      if (taskToEdit) {
        openedInitialTaskIdRef.current = initialTaskId;
        handleOpenEditForm(taskToEdit, requestedFormTrigger);
      } else {
        tasksHeading.current?.focus();
      }
      onInitialTaskOpened?.();
    } else if (!initialTaskId) {
      openedInitialTaskIdRef.current = null;
    }
  }, [initialTaskId, notes, onInitialTaskOpened, requestedFormTrigger]);

  // Add Attached URL
  const handleAddUrl = () => {
    const result = appendPendingUrl(formUrls, urlAddressInput, urlTitleInput);
    if (result.error) { setUrlError(result.error); return; }
    setFormUrls(result.urls);
    setUrlTitleInput('');
    setUrlAddressInput('');
    setUrlError('');
  };

  const handleRemoveUrl = (id: string) => {
    setFormUrls(formUrls.filter((u) => u.id !== id));
  };

  // Add Subtask
  const handleAddSubtask = () => {
    const result = appendPendingSubtask(formSubtasks, subtaskInput, subtaskDurationInput);
    if (result.error) { setFormError(result.error); return; }
    setFormSubtasks(result.subtasks);
    setSubtaskInput('');
    setSubtaskDurationInput('');
    setFormError('');
  };

  const handleUpdateSubtaskDuration = (id: string, raw: string) => {
    const cleaned = raw.trim();
    const parsed = cleaned === '' ? undefined : parseInt(cleaned, 10);
    const nextDuration = parsed !== undefined && Number.isFinite(parsed) && parsed > 0
      ? Math.min(525600, parsed)
      : undefined;
    setFormSubtasks(current => current.map(s =>
      s.id === id ? { ...s, durationMinutes: nextDuration } : s
    ));
  };

  const handleRemoveSubtask = (id: string) => {
    setFormSubtasks(formSubtasks.filter((s) => s.id !== id));
  };

  // Save Task (Create or Update)
  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current || !formTitle.trim()) return;
    const deadlineError = deadlineValidationError(formDeadline, new Date(), editingTaskId ? originalDeadline.current : undefined);
    if (deadlineError) { setFormError(deadlineError); return; }
    const pendingUrl = appendPendingUrl(formUrls, urlAddressInput, urlTitleInput);
    if (pendingUrl.error) { setUrlError(pendingUrl.error); setFormError(pendingUrl.error); return; }
    const pendingSubtask = appendPendingSubtask(formSubtasks, subtaskInput, subtaskDurationInput);
    if (pendingSubtask.error) { setFormError(pendingSubtask.error); return; }
    const savedUrls = pendingUrl.urls;
    const savedSubtasks = pendingSubtask.subtasks;
    submitting.current = true;
    const fields = {
      text: formTitle.trim(),
      description: formDescription.trim() || undefined,
      durationMinutes: completeChecklistEstimate(savedSubtasks) ?? formDuration,
      priority: formPriority,
      deadline: deadlineFields.value,
      attachedUrls: savedUrls.length > 0 ? savedUrls : undefined,
      subtasks: savedSubtasks.length > 0 ? savedSubtasks : undefined,
    };
    if (editingTaskId) {
      onTaskAction(editingTaskId, { kind: 'edit', fields });
      onTaskSaved?.(editingTaskId);
    } else {
      const newTask: QuickNote = {
        ...fields,
        id: `task-${crypto.randomUUID()}`,
        isDone: savedSubtasks.length > 0 && savedSubtasks.every(st => st.isDone),
        createdAt: Date.now(),
      };
      onUpdateNotes(current => [newTask, ...current]);
      onTaskSaved?.(newTask.id);
    }

    setIsFormOpen(false);
  };

  const [deleted, setDeleted] = useState<{ task: QuickNote; index: number }[]>([]);
  useEffect(() => {
    if (!deleted.length) return;
    const timeout = window.setTimeout(() => setDeleted([]), 8000);
    return () => window.clearTimeout(timeout);
  }, [deleted]);

  const undoDeletion = () => {
    onUpdateNotes(current => {
      const restored = [...current];
      for (const { task, index } of [...deleted].reverse()) {
        if (!restored.some(note => note.id === task.id)) restored.splice(index, 0, task);
      }
      return restored;
    });
    setDeleted([]);
  };

  const handleDeleteTask = (taskId: string) => {
    const index = notes.findIndex(note => note.id === taskId);
    if (index < 0) return;
    const warning = taskDeletionWarning(notes[index], castleEconomy, new Date());
    if (warning && !window.confirm(warning)) return;
    setDeleted(previous => [...previous, { task: notes[index], index }]);
    onUpdateNotes(current => current.filter(note => note.id !== taskId));
  };

  const projection = useMemo(() => projectTaskList(periodNotes, now), [periodNotes, now]);
  const { pending: remainingTasks, completed: completedTasks } = useMemo(
    () => selectTaskRows(projection, activeTab, '', taskSort, taskSortDirection),
    [projection, activeTab, taskSort, taskSortDirection],
  );
  const tabTasks = activeTab === 'Completed' ? completedTasks : remainingTasks;


  const renderTaskRow = (row: TaskRow) => {
    const { task } = row;
    const deadlineInfo = taskDeadlineBadge(row, projection.clock);
    const subtasks = task.subtasks || [];
    const completedSubtasks = subtasks.filter((s) => s.isDone).length;
    const effectiveDuration = completeChecklistEstimate(subtasks) ?? task.durationMinutes;
    const cashEstimate = castleActive ? formatTaskCashEstimate({ ...task, durationMinutes: effectiveDuration }, now) : undefined;
    const hasMetadata = !!(castleActive || task.priority || effectiveDuration || deadlineInfo || (task.attachedUrls && task.attachedUrls.length > 0));

    return (
      <SwipeTaskRow
        key={task.id}
        task={task}
        onView={trigger => onViewTask(task.id, trigger)}
        onEdit={trigger => handleOpenEditForm(task, trigger)}
        onDelete={() => handleDeleteTask(task.id)}
      >
          {/* Top Row: Checkbox, Title & Actions */}
          <div className="task-line-head">
            <div className="flex items-start gap-2 sm:gap-2.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => onTaskAction(task.id, { kind: 'toggleTask' })}
                className="task-card-check mt-0.5 grid h-6 w-6 place-items-center rounded-md text-serene-text-muted hover:text-serene-primary dark:hover:text-serene-primary-dark transition-colors shrink-0"
                title={task.isDone ? 'Mark as incomplete' : 'Mark as complete'}
                aria-label={task.isDone ? `Mark ${task.text} incomplete` : `Complete ${task.text}`}
              >
                {task.isDone ? (
                  <CheckSquare className="w-5 h-5 text-serene-primary dark:text-serene-primary-dark" />
                ) : (
                  <Square className="w-5 h-5" />
                )}
              </button>
              
              <div className="flex-1 min-w-0">
                <h3
                  className={`text-[0.9375rem] font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary leading-snug break-words ${
                    task.isDone
                      ? 'line-through text-serene-text-muted dark:text-serene-text-darkMuted'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={(event) => onViewTask(task.id, event.currentTarget)}
                    className="max-w-full rounded text-left [overflow-wrap:anywhere] hover:text-serene-primary dark:hover:text-serene-primary-dark"
                  >
                    {task.text}
                  </button>
                </h3>
                {task.description && (
                  <div className={`mt-1 leading-relaxed ${task.isDone ? 'line-through opacity-70' : ''}`}>
                    <SafeDescription
                      text={task.description}
                      lineClamp={3}
                      className="text-[0.8438rem] md:text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Also available to keyboard and screen reader users on phones. */}
            <div className="task-card-actions flex items-center">
              <button
                type="button"
                onClick={(event) => handleOpenEditForm(task, event.currentTarget)}
                className="p-1.5 rounded-lg text-serene-text-muted hover:text-serene-primary dark:hover:text-serene-primary-dark hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                title="Edit Task"
                aria-label={`Edit ${task.text}`}
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteTask(task.id)}
                className="p-1.5 rounded-lg text-serene-text-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                title="Delete Task"
                aria-label={`Delete ${task.text}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {hasMetadata && (
            <div className="task-card-metadata">
              {task.priority && (
                <span className="task-priority">{task.priority}</span>
              )}
              <div className="task-facts">
                {/* Estimated Time Badge */}
                {!!effectiveDuration && (
                  <span className="task-duration max-md:font-mono font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary">
                    <Clock className="w-3 h-3 text-serene-text-muted" />
                    {formatMinutesToHours(effectiveDuration)}
                  </span>
                )}

                {castleActive && (
                  <span title={cashEstimate ? 'Estimated cash value. Earnings use the actual time you report.' : 'Add an estimated duration to see the cash value.'}
                    className="task-earnings text-xs font-medium tabular-nums text-emerald-700 dark:text-emerald-300">
                    {cashEstimate ? (
                      <>
                        <Money size={15} aria-hidden="true" />
                        {cashEstimate.replace(/^\$/, '')}
                      </>
                    ) : (
                      <>
                        <span className="md:sr-only">Add time estimate for cash value</span>
                        <span aria-hidden="true" className="hidden md:inline text-serene-text-muted">—</span>
                      </>
                    )}
                  </span>
                )}

                {/* Deadline Badge */}
                {deadlineInfo && (
                  <span
                    className={`task-deadline inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium border ${
                      deadlineInfo.isOverdue
                        ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50'
                        : deadlineInfo.isDueSoon
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/50'
                        : 'bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-secondary dark:text-serene-text-darkSecondary border-serene-border-light dark:border-serene-border-dark'
                    }`}
                  >
                    <Calendar className="w-3 h-3" />
                    {deadlineInfo.label}
                  </span>
                )}
              </div>
              {/* Attached resources */}
              {task.attachedUrls && task.attachedUrls.length > 0 && (
                <TaskLinks links={task.attachedUrls} compact />
              )}
            </div>
          )}

          {/* Subtasks Checklist Section */}
          {subtasks.length > 0 && (
            <div className="task-checklist">
              <button
                type="button"
                aria-expanded={Boolean(expandedChecklists[task.id])}
                aria-controls={"task-checklist-" + task.id}
                onClick={() => setExpandedChecklists((current) => ({ ...current, [task.id]: !current[task.id] }))}
                className="flex min-h-10 w-full items-center gap-2 text-left text-sm"
              >
                <span>Checklist</span>
                <span aria-hidden="true" className="task-checklist-progress">
                  <span style={{ width: `${(completedSubtasks / subtasks.length) * 100}%` }} />
                </span>
                <span className="mobile-metadata text-[0.8125rem]">{completedSubtasks} / {subtasks.length}</span>
                <CaretDown aria-hidden="true" className={expandedChecklists[task.id] ? "ml-auto rotate-180" : "ml-auto"} />
              </button>

              {/* Subtasks checklist items */}
              <div id={"task-checklist-" + task.id} className={expandedChecklists[task.id] ? "space-y-1" : "hidden"}>
                {subtasks.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onTaskAction(task.id, { kind: 'toggleSubtask', subtaskId: st.id })}
                    aria-pressed={st.isDone}
                    className="task-checklist-item w-full flex items-center gap-2 py-1 md:py-0.5 px-1 rounded-md text-left text-sm md:text-xs hover:bg-black/5 dark:hover:bg-white/5 transition-colors group/sub"
                  >
                    {st.isDone ? (
                      <CheckSquare className="w-3.5 h-3.5 text-serene-primary dark:text-serene-primary-dark shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-serene-text-muted shrink-0" />
                    )}
                    <span
                      className={`min-w-0 flex-1 break-words whitespace-pre-line ${
                        st.isDone
                          ? 'line-through text-serene-text-muted dark:text-serene-text-darkMuted'
                          : 'text-serene-text-primary dark:text-serene-text-darkPrimary'
                      }`}
                    >
                      {st.text}
                    </span>
                    {st.durationMinutes ? (
                      <span className="shrink-0 font-mono text-[0.6875rem] text-serene-text-muted tabular-nums">
                        {formatMinutesToHours(st.durationMinutes)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          )}
      </SwipeTaskRow>
    );
  };

  const renderFilter = () => {
    const expanded = openFilter;
    const id = 'task-filter-menu';
    const count = taskTabCount(projection, activeTab);
    return (
      <div className="tasks-filter-picker relative min-w-0 md:hidden">
        <button
          type="button"
          aria-label={`Filters: ${activeTab} (${count})`}
          aria-expanded={expanded}
          aria-controls={expanded ? id : undefined}
          onClick={(event) => {
            filterTriggerRef.current = event.currentTarget;
            setOpenFilter(!expanded);
          }}
          className="tasks-mobile-filter-trigger"
        >
          <FunnelSimple size={15} aria-hidden="true" />
          <span>{activeTab === 'High Priority' ? 'High' : activeTab}</span>
          <span>({count})</span>
          <CaretDown size={13} aria-hidden="true" className={expanded ? 'rotate-180' : ''} />
        </button>
        {expanded && (
          <div id={id} role="group" aria-label="Filter tasks"
            className="task-options absolute top-full right-0 z-[80] mt-1 w-44 max-h-[60dvh] overflow-y-auto rounded-xl border p-1 shadow-xl">
            {taskFilterTabs.map(tab => (
              <button key={tab} type="button" aria-pressed={activeTab === tab}
                aria-label={`${tab} (${taskTabCount(projection, tab)})`}
                onClick={() => {
                  setActiveTab(tab);
                  setOpenFilter(false);
                  filterTriggerRef.current?.focus({ preventScroll: true });
                }}
                className={`flex min-h-11 lg:min-h-9 w-full items-center justify-between rounded-lg px-3 text-sm lg:text-xs font-medium ${activeTab === tab ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300' : 'hover:bg-black/5 dark:hover:bg-white/5'}`}>
                <span>{tab}</span>
                <span className="tabular-nums">{taskTabCount(projection, tab)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="task-workspace w-full h-full">
      <div className="task-inner">
      <header className="tasks-toolbar">
        <div data-date-range={hasPeriodBudget && period !== "Today" ? true : undefined} className="tasks-toolbar-heading w-full min-w-0 flex items-center justify-between gap-2 sm:gap-4">
          
          {/* Left: Back button + Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {onBackToDashboard && (
              <button
                onClick={onBackToDashboard}
                className="tasks-back p-1.5 sm:p-2 rounded-full bg-transparent hover:bg-white/5 text-serene-text-secondary dark:text-serene-text-darkSecondary border border-transparent transition-colors shrink-0"
                title="Back to Main Dashboard"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            <h1 ref={tasksHeading} tabIndex={-1}>
                Tasks
              </h1>

          </div>

          {renderFilter()}
          <div className="tasks-period flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <label className="tasks-period-picker md:order-last flex shrink-0 items-center gap-1 sm:gap-2 text-xs sm:text-sm font-semibold">
              <span className="hidden md:inline"><Calendar size={18} aria-hidden="true" /></span>
              <select
                aria-label="Task time period"
                value={period}
                onChange={(event) => { setPeriod(event.target.value as TaskPeriod); setActiveTab('All'); }}
                className="min-h-[34px] sm:min-h-[32px] min-w-[76px] sm:min-w-[88px] rounded-lg border border-serene-border-light bg-transparent px-2 text-xs sm:text-sm text-serene-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:border-serene-border-dark dark:text-serene-text-darkPrimary"
              >
                {taskPeriods.map((value) => (
                  <option key={value} value={value}>{value === 'Undated' && undatedCount ? `Undated (${undatedCount})` : value}</option>
                ))}
              </select>
            </label>
            {hasPeriodBudget && (
              <div className="tasks-dates flex items-center gap-1.5 sm:gap-2">
                {period === 'Today' ? (
                  <>
                    <label
                      onClick={(e) => {
                        const input = (e.currentTarget as HTMLElement).querySelector('input[type="date"]') as HTMLInputElement | null;
                        triggerPicker(input);
                      }}
                      className="relative inline-flex min-h-[34px] sm:min-h-[32px] items-center rounded-lg border border-serene-border-light bg-transparent px-2 text-xs font-semibold dark:border-serene-border-dark focus-within:ring-2 focus-within:ring-serene-primary cursor-pointer"
                    >
                      <Calendar className="mr-1.5 hidden max-md:block" size={15} aria-hidden="true" />
                      {formatDDMMMYY(customRange?.start ?? range.start)}
                      <input
                        aria-label="Pick date"
                        type="date"
                        value={formatLocalYMD(customRange?.start ?? range.start)}
                        onChange={(e) => handleTodayDateChange(e.target.value)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label
                      onClick={(e) => {
                        const input = (e.currentTarget as HTMLElement).querySelector('input[type="date"]') as HTMLInputElement | null;
                        triggerPicker(input);
                      }}
                      className="relative inline-flex min-h-[34px] sm:min-h-[32px] items-center rounded-lg border border-serene-border-light bg-transparent px-2 text-xs font-semibold dark:border-serene-border-dark focus-within:ring-2 focus-within:ring-serene-primary cursor-pointer"
                    >
                      {formatDDMMMYY(customRange?.start ?? range.start)}
                      <input
                        aria-label="Pick start date"
                        type="date"
                        value={formatLocalYMD(customRange?.start ?? range.start)}
                        onChange={(e) => handleDateStartChange(e.target.value)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                    <span className="text-xs text-serene-text-muted shrink-0">–</span>
                    <label
                      onClick={(e) => {
                        const input = (e.currentTarget as HTMLElement).querySelector('input[type="date"]') as HTMLInputElement | null;
                        triggerPicker(input);
                      }}
                      className="relative inline-flex min-h-[34px] sm:min-h-[32px] items-center rounded-lg border border-serene-border-light bg-transparent px-2 text-xs font-semibold dark:border-serene-border-dark focus-within:ring-2 focus-within:ring-serene-primary cursor-pointer"
                    >
                      {formatDDMMMYY(customRange?.end ?? defaultEndInclusive)}
                      <input
                        aria-label="Pick end date"
                        type="date"
                        value={formatLocalYMD(customRange?.end ?? defaultEndInclusive)}
                        onChange={(e) => handleDateEndChange(e.target.value)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {period !== 'Undated' && period !== 'All time' && undatedCount > 0 && (
          <button type="button" className="tasks-undated-link flex min-h-11 items-center gap-2 text-sm font-medium text-serene-primary underline-offset-4 hover:underline dark:text-serene-primary-dark"
            onClick={() => { setPeriod('Undated'); setActiveTab('All'); }}>
            View {undatedCount} undated {undatedCount === 1 ? 'task' : 'tasks'} <span aria-hidden="true">→</span>
          </button>
        )}
        {rangeError && <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">{rangeError}</p>}

        <section className="task-outlook" aria-label={hasPeriodBudget ? 'Time budget' : 'Task summary'} aria-live="polite">
          <div className="task-summary">
            <div className="task-summary-label">
              <Clock size={18} /> {hasPeriodBudget ? 'Time budget' : 'Work planned'}
            </div>
            <div className="task-balance" data-over={hasPeriodBudget && periodBuffer.bufferMinutes < 0}>
              <strong>{hasPeriodBudget ? formatPeriodMinutes(Math.abs(periodBuffer.bufferMinutes)) : loadSummary.formattedPending}</strong>
              {hasPeriodBudget ? periodBuffer.bufferMinutes < 0 ? 'over budget' : 'to spare' : 'pending'}
            </div>
            {hasPeriodBudget && (() => {
              const planned = periodLoad.pendingMinutes;
              const available = Math.max(0, range.availableMinutes);
              const over = planned > available;
              const fillPct = Math.min(100, (planned / Math.max(1, available)) * 100);
              const usedPct = available > 0 ? Math.round((planned / available) * 100) : planned > 0 ? 100 : 0;
              return (
                <>
                  <div className="task-meter-row">
                    <div className="task-meter" data-over={over || undefined} aria-hidden="true">
                      <span style={{ width: `${fillPct}%` }} />
                    </div>
                    <span className="task-meter-pct" data-over={over || undefined}>{usedPct}% used</span>
                  </div>
                  <div className="task-figures">
                    <span><b>{formatPeriodMinutes(planned)}</b> planned</span>
                    <span><b>{formatPeriodMinutes(available)}</b> available</span>
                  </div>
                </>
              );
            })()}
            {!hasPeriodBudget && (
              <div className="task-figures">
                <span><b>{loadSummary.pendingCount}</b> remaining</span>
                <span><b>{totalCompleted}</b> completed</span>
              </div>
            )}
          </div>
        </section>
        {period === 'Undated' && <p className="text-sm mt-2">Add a due date to include these tasks in your time budget.</p>}
        <div className="task-filter-sort-row">
          <div className="task-tabs flex min-w-0 flex-1 items-end" role="group" aria-label="Filter tasks">
            {taskFilterTabs.map(tab => (
              <button type="button" key={tab} aria-pressed={activeTab === tab}
                aria-label={`${tab} (${taskTabCount(projection, tab)})`}
                onClick={() => setActiveTab(tab)}>
                {tab === 'High Priority' ? 'High' : tab} <span>{taskTabCount(projection, tab)}</span>
              </button>
            ))}
          </div>
          <TaskSortControl value={taskSort} direction={taskSortDirection} onChange={handleTaskSortChange}
            onDirectionToggle={toggleTaskSortDirection} className="task-sort-control--desktop" />
        </div>
      </header>

      <div className="tasks-list">
          {remainingTasks.length === 0 && completedTasks.length === 0 ? (
            <div className="min-h-[280px] py-12 text-center flex flex-col items-center justify-center p-6">
              <div className="w-12 h-12 flex items-center justify-center text-serene-text-muted mb-3">
                <CheckSquare className="w-6 h-6 opacity-60" />
              </div>
              <h3 className="text-base font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
                No tasks found
              </h3>
              <p className="text-xs text-serene-text-muted mt-1 max-w-sm">
                {activeTab !== 'All'
                ? `No tasks match the ${activeTab} filter.`
                  : hasPeriodBudget ? 'No tasks are due in the selected dates.' : 'No tasks in this view.'}
              </p>
            {activeTab !== 'All' ? (
              <button className="task-add" onClick={() => setActiveTab('All')}>Clear filter</button>
            ) : <button
                onClick={(event) => handleOpenCreateForm(event.currentTarget)}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 bg-serene-primary hover:bg-serene-primary-hover text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create a task</span>
            </button>}
            </div>
          ) : activeTab === 'All' ? (
            <div className="space-y-6">
              {/* Remaining Section */}
              {remainingTasks.length > 0 && (
                <section aria-label="Remaining tasks" className="space-y-2.5">
                  <div className="task-list-heading-row">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-serene-text-secondary dark:text-serene-text-darkSecondary flex items-center gap-2">
                      <span>Remaining</span>
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-serene-text-primary dark:text-serene-text-darkPrimary">
                        {remainingTasks.length}
                      </span>
                    </h2>
                    <TaskSortControl value={taskSort} direction={taskSortDirection} onChange={handleTaskSortChange}
                      onDirectionToggle={toggleTaskSortDirection} className="task-sort-control--mobile" />
                  </div>
                  <motion.div
                    className="task-rows"
                    variants={staggerContainerVariants}
                    initial="initial"
                    animate="animate"
                  >
                    {remainingTasks.map(renderTaskRow)}
                  </motion.div>
                </section>
              )}

              {/* Completed Section (collapsible in All view) */}
              {completedTasks.length > 0 && (
                <section aria-label="Completed tasks" className={`${remainingTasks.length > 0 ? 'pt-4 border-t border-serene-border-light/60 dark:border-serene-border-dark/60' : ''} space-y-2.5`}>
                  <div className="task-list-heading-row">
                    <button
                      type="button"
                      onClick={() => setShowCompletedInAll((prev) => !prev)}
                      aria-expanded={showCompletedInAll} className="task-completed flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Completed</span>
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                        {completedTasks.length}
                      </span>
                      {showCompletedInAll ? (
                        <CaretUp className="w-3.5 h-3.5 text-serene-text-muted ml-0.5" />
                      ) : (
                        <CaretDown className="w-3.5 h-3.5 text-serene-text-muted ml-0.5" />
                      )}
                    </button>
                    {remainingTasks.length === 0 && <TaskSortControl value={taskSort} direction={taskSortDirection}
                      onChange={handleTaskSortChange} onDirectionToggle={toggleTaskSortDirection} className="task-sort-control--mobile" />}
                  </div>
                  {showCompletedInAll && (
                    <motion.div
                    className="task-rows"
                      variants={staggerContainerVariants}
                      initial="initial"
                      animate="animate"
                    >
                      {completedTasks.map(renderTaskRow)}
                    </motion.div>
                  )}
                </section>
              )}
            </div>
          ) : (
            /* Specific Filtered Tab View ('Urgent', 'High Priority', 'Medium', 'Low', 'Due Soon', 'Completed') */
            <section aria-label={`${activeTab} tasks`} className="space-y-2.5">
              <div className="task-list-heading-row">
                <h2 className="text-sm font-bold uppercase tracking-wider text-serene-text-secondary dark:text-serene-text-darkSecondary flex items-center gap-2">
                  <span>{activeTab}</span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-serene-text-primary dark:text-serene-text-darkPrimary">
                    {tabTasks.length}
                  </span>
                </h2>
                <TaskSortControl value={taskSort} direction={taskSortDirection} onChange={handleTaskSortChange}
                  onDirectionToggle={toggleTaskSortDirection} className="task-sort-control--mobile" />
              </div>
              <motion.div
                    className="task-rows"
                variants={staggerContainerVariants}
                initial="initial"
                animate="animate"
              >
                {tabTasks.map(renderTaskRow)}
              </motion.div>
            </section>
          )}
        {(remainingTasks.length > 0 || completedTasks.length > 0) && (
          <button type="button" className="task-add" onClick={event => handleOpenCreateForm(event.currentTarget)}>
            <Plus size={18} /> Add task
          </button>
        )}
      </div>
      </div>

      {deleted.length > 0 && createPortal(
        <div role="status" className="task-delete-notice">
          <span>{deleted.length === 1 ? 'Task deleted' : `${deleted.length} tasks deleted`}</span>
          <button type="button" onClick={undoDeletion}>{deleted.length === 1 ? 'Undo' : 'Undo all'}</button>
        </div>, document.body
      )}
      {/* 3. MODAL: TASK CREATION & EDITING */}
      {isFormOpen && (
        <TaskEditorDialog
          editing={editingTaskId !== null}
          title={formTitle}
          returnFocus={formTrigger.current}
          fallbackFocus={tasksHeading}
          onTitleChange={setFormTitle}
          onClose={requestCloseForm}
          onSubmit={handleSaveTask}
        >
              {(formDeadlineError || formError) && <p role="alert" className="text-sm text-rose-500">{formDeadlineError || formError}</p>}
              {planningWarnings.map(warning => <p key={warning} role="status" className="text-sm text-amber-700 dark:text-amber-300">{warning}</p>)}
              {duplicateTask && <button type="button" className="min-h-11 text-sm font-semibold text-serene-primary underline" onClick={event => {
                if (formSnapshot() !== initialForm.current && !window.confirm('Discard this draft and view the existing task?')) return;
                setIsFormOpen(false);
                onViewTask(duplicateTask.id, event.currentTarget);
              }}>View existing task</button>}
              {editingCommitment && <p role="note" className="text-sm text-serene-text-secondary dark:text-serene-text-darkSecondary">This task has an existing castle commitment of ${(editingCommitment.estimatedValueCents / 100).toFixed(2)} for {editingCommitment.date}. Editing its title, estimate, priority or deadline keeps that original obligation. Use the castle commitment controls to replace it.</p>}
              {/* Description input */}
              <div className="composer-notes">
                <label htmlFor="task-notes">Notes <span>(optional)</span></label>
                <textarea id="task-notes" rows={2} value={formDescription}
                  onChange={event => setFormDescription(event.target.value)}
                  placeholder="Add context, reminders or meeting notes" />
              </div>
              <div className="composer-plan">
                <fieldset>
                  <legend>Priority</legend>
                  <div className="composer-priorities">
                    {(['urgent', 'high', 'medium', 'low'] as const).map(priority => (
                      <button type="button" key={priority} data-priority={priority}
                        aria-pressed={formPriority === priority} onClick={() => setFormPriority(priority)}>
                        {priority}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {subtaskTotalMinutes !== undefined ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary">
                      Estimate <span className="font-normal text-serene-text-muted">(from subtasks)</span>
                    </span>
                    <span className="min-h-10 inline-flex items-center rounded-lg border border-serene-border-light bg-serene-surfaceAlt-light px-3 py-1.5 text-sm font-semibold tabular-nums text-serene-primary dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark dark:text-serene-primary-dark">
                      {formatMinutesToHours(subtaskTotalMinutes)}
                    </span>
                  </div>
                ) : (
                  <EstimatedDurationPicker minutes={formDuration} onChange={setFormDuration} label="Estimate" />
                )}
              </div>
              <div className="composer-deadline">
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <span>Deadline</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDeadlineDateChange(todayYMD)}
                      className={`px-2 py-0.5 rounded-md text-[0.6875rem] font-medium border transition-colors ${
                        deadlineFields.date === todayYMD
                          ? 'bg-serene-primary text-white border-serene-primary'
                          : 'bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-muted hover:text-serene-text-primary border-serene-border-light dark:border-serene-border-dark'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeadlineDateChange(tomorrowYMD)}
                      className={`px-2 py-0.5 rounded-md text-[0.6875rem] font-medium border transition-colors ${
                        deadlineFields.date === tomorrowYMD
                          ? 'bg-serene-primary text-white border-serene-primary'
                          : 'bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-muted hover:text-serene-text-primary border-serene-border-light dark:border-serene-border-dark'
                      }`}
                    >
                      Tomorrow
                    </button>
                    {formDeadline && (
                      <button
                        type="button"
                        onClick={() => setFormDeadline('')}
                        className="px-1.5 py-0.5 text-[0.6875rem] text-serene-text-muted hover:text-rose-500 transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div
                    onClick={(e) => {
                      const input = (e.currentTarget as HTMLElement).querySelector('input[type="date"]') as HTMLInputElement | null;
                      triggerPicker(input);
                    }}
                    className="relative flex items-center cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 absolute left-3 text-serene-text-muted pointer-events-none" />
                    <input
                      type="date"
                      aria-label="Due date" value={deadlineFields.date}
                      min={editingTaskId && formDeadline === originalDeadline.current ? undefined : todayYMD}
                      onChange={(e) => handleDeadlineDateChange(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl text-xs text-serene-text-primary dark:text-serene-text-darkPrimary focus:outline-none focus:ring-2 focus:ring-serene-primary/40 focus:border-serene-primary [color-scheme:light] dark:[color-scheme:dark] cursor-pointer"
                    />
                  </div>
                  <div
                    onClick={(e) => {
                      const input = (e.currentTarget as HTMLElement).querySelector('input[type="time"]') as HTMLInputElement | null;
                      triggerPicker(input);
                    }}
                    className="relative flex items-center cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 absolute left-3 text-serene-text-muted pointer-events-none" />
                    <input
                      type="time"
                      aria-label="Due time" value={deadlineFields.time}
                      onChange={(e) => handleDeadlineTimeChange(e.target.value)}
                      placeholder="Optional time"
                      className="w-full pl-8 pr-3 py-2 bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl text-xs text-serene-text-primary dark:text-serene-text-darkPrimary focus:outline-none focus:ring-2 focus:ring-serene-primary/40 focus:border-serene-primary [color-scheme:light] dark:[color-scheme:dark] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
              <p className="text-xs text-serene-text-muted">A date without a time lasts until the end of that local day.</p>
              {formSubtasks.length > 0 && subtaskTotalMinutes === undefined && <p className="text-xs text-serene-text-muted">Some checklist estimates are missing. The parent estimate stays in use until every step has an estimate.</p>}
              {/* Attached URLs Section */}
              <details className="composer-extra">
                <summary><LinkIcon size={17} /> Reference links ({formUrls.length}) <CaretDown /></summary>
                
                {formUrls.length > 0 && (
                  <div className="space-y-1.5 mb-2">
                    {formUrls.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <LinkIcon className="w-3.5 h-3.5 text-serene-primary shrink-0" />
                          <span className="font-medium text-serene-text-primary dark:text-serene-text-darkPrimary truncate">
                            {u.title ? `${u.title} (${u.url})` : u.url}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove link ${u.title || u.url}`} onClick={() => handleRemoveUrl(u.id)}
                          className="text-serene-text-muted hover:text-rose-500 shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    aria-label="Link title" value={urlTitleInput}
                    onChange={(e) => setUrlTitleInput(e.target.value)}
                    placeholder="Link title (optional)"
                    className="px-3 py-1.5 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl text-xs text-serene-text-primary dark:text-serene-text-darkPrimary placeholder:text-serene-text-muted focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      aria-label="Link address" value={urlAddressInput}
                      onChange={(e) => {
                        setUrlAddressInput(e.target.value);
                        if (urlError) setUrlError('');
                      }}
                      placeholder="https://example.com"
                      className="flex-1 px-3 py-1.5 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl text-xs text-serene-text-primary dark:text-serene-text-darkPrimary placeholder:text-serene-text-muted focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddUrl}
                      className="px-2.5 py-1.5 bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-serene-primary dark:text-serene-primary-dark font-semibold rounded-xl text-xs hover:bg-serene-primary-soft dark:hover:bg-serene-primary/20 shrink-0"
                    >
                      Add URL
                    </button>
                  </div>
                </div>
                {urlError && <p className="text-[0.6875rem] text-rose-500">{urlError}</p>}
              </details>
              {/* Subtasks Builder */}
              <details className="composer-extra">
                <summary><CheckSquare size={17} /> Checklist ({formSubtasks.length}) <CaretDown /></summary>
                {formSubtasks.length > 0 && (
                  <div className="space-y-1.5 mb-2">
                    {formSubtasks.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark text-xs"
                      >
                        <span className="flex-1 text-serene-text-primary dark:text-serene-text-darkPrimary truncate">
                          {st.text}
                        </span>
                        <label className="flex items-center gap-1 shrink-0 text-[0.6875rem] text-serene-text-muted">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Estimated minutes for ${st.text}`}
                            value={st.durationMinutes ?? ''}
                            placeholder="min"
                            onChange={(e) => {
                              const val = e.currentTarget.value.trim();
                              if (/^[0-9]*$/.test(val)) handleUpdateSubtaskDuration(st.id, val);
                            }}
                            className="w-12 rounded-md border border-serene-border-light dark:border-serene-border-dark bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 px-1.5 py-0.5 text-center text-[0.6875rem] tabular-nums text-serene-text-primary dark:text-serene-text-darkPrimary placeholder:text-serene-text-muted focus:outline-none"
                          />
                          <span>m</span>
                        </label>
                        <button
                          type="button"
                          aria-label={`Remove item ${st.text}`} onClick={() => handleRemoveSubtask(st.id)}
                          className="text-serene-text-muted hover:text-rose-500 shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="New checklist item" value={subtaskInput}
                    onChange={(e) => setSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="Add a step"
                    className="flex-1 min-w-0 px-3 py-1.5 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl text-xs text-serene-text-primary dark:text-serene-text-darkPrimary placeholder:text-serene-text-muted focus:outline-none"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Estimated minutes for new checklist item"
                    value={subtaskDurationInput}
                    onChange={(e) => {
                      const val = e.currentTarget.value.trim();
                      if (/^[0-9]*$/.test(val)) setSubtaskDurationInput(val);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="min"
                    className="w-14 shrink-0 px-2 py-1.5 text-center bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl text-xs tabular-nums text-serene-text-primary dark:text-serene-text-darkPrimary placeholder:text-serene-text-muted focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className="px-3 py-1.5 bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-serene-primary dark:text-serene-primary-dark font-semibold rounded-xl text-xs hover:bg-serene-primary-soft dark:hover:bg-serene-primary/20 shrink-0"
                  >
                    Add
                  </button>
                </div>
              </details>
        </TaskEditorDialog>
      )}
    </div>
  );
};
