import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, X, ArrowRight } from '@phosphor-icons/react';
import { modalBackdropVariants, modalContentVariants } from '../../utils/motion';
import type { QuickNote, TaskPriority } from '../../types';
import { deadlineValidationError, taskPlanningConflict, findDuplicateTask } from '../Tasks/taskPlanning';
import { newTaskDate } from '../Tasks/taskDeadlineEditor';
import { BudgetDecision } from '../Tasks/BudgetDecision';
import type { ScheduleConflict } from '../../utils/planning/conflict';
import { EstimatedDurationPicker } from '../Common/EstimatedDurationPicker';
import { DifficultyPicker } from '../Tasks/DifficultyPicker';
import type { Context } from '../../utils/planning/types';

export type QuickTaskDraft = { text: string; durationMinutes: number; priority: TaskPriority; deadline: string; difficulty?: QuickNote['difficulty'] };

export interface QuickAddTaskModalProps {
  isOpen: boolean;
  initialDate?: string;
  notes?: QuickNote[];
  availableMinutes?: number;
  planningContext?: Context;
  onClose: () => void;
  onViewExistingTask?: (taskId: string) => void;
  onAddTask: (task: QuickTaskDraft) => void;
  onOpenFullTasksView?: (draft: QuickTaskDraft) => void;
}

type Priority = TaskPriority;
type DeadlineChoice = 'today' | 'tomorrow' | 'custom';

const DEADLINE_CHOICES: { value: DeadlineChoice; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'custom', label: 'Custom' },
];

const controlClass = 'min-h-11 rounded-lg border px-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-serene-primary';
const selectedClass = 'border-serene-primary bg-serene-primary/15 text-serene-primary dark:text-serene-primary-dark';
const idleClass = 'border-serene-border-light bg-serene-surfaceAlt-light/40 text-serene-text-secondary hover:border-serene-primary dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark/40 dark:text-serene-text-darkSecondary';

export const QuickAddTaskModal: React.FC<QuickAddTaskModalProps> = React.memo(({
  isOpen, initialDate, onClose, onAddTask, onOpenFullTasksView, notes = [], availableMinutes, planningContext, onViewExistingTask,
}) => {
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [priority, setPriority] = useState<Priority>('medium');
  const [difficulty, setDifficulty] = useState<QuickNote['difficulty']>();
  const [choice, setChoice] = useState<DeadlineChoice>('today');
  const openedDate = useRef('');
  const [deadline, setDeadline] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('');
  const [clock, setClock] = useState(() => new Date());
  const [submitError, setSubmitError] = useState('');
  const [conflict, setConflict] = useState<ScheduleConflict>();
  const submitting = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!isOpen || !mounted) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    submitting.current = false;
    setConflict(undefined);
    setSubmitError('');
    const now = new Date();
    setClock(now);
    setTitle('');
    setDuration(30);
    setPriority('medium');
    setDifficulty(undefined);
    const { today, tomorrow, date } = newTaskDate(now, initialDate);
    openedDate.current = date;
    setChoice(date === today ? 'today' : date === tomorrow ? 'tomorrow' : 'custom');
    setDeadline(date);
    setDeadlineTime('');
    inputRef.current?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, [isOpen, mounted, initialDate]);

  useEffect(() => {
    if (!isOpen) return;
    const refresh = () => setClock(new Date());
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); };
  }, [isOpen]);

  const requestClose = () => {
    const dirty = !!title.trim() || duration !== 30 || priority !== 'medium' || !!difficulty || deadline !== openedDate.current || !!deadlineTime;
    if (!dirty || window.confirm('Discard this unsaved task draft?')) onClose();
  };
  const deadlineValue = deadline ? `${deadline}${deadlineTime ? ` ${deadlineTime}` : ''}` : '';
  const deadlineError = deadlineValidationError(deadlineValue, clock);
  const duplicateTask = findDuplicateTask({ text: title, deadline: deadlineValue || undefined }, notes, clock);

  const selectDeadline = (value: DeadlineChoice) => {
    setChoice(value);
    setSubmitError('');
    const dates = newTaskDate(new Date(), deadline);
    setDeadline(value === 'custom' ? dates.date : dates[value]);
  };

  const saveTask = (confirmed = false) => {
    const trimmed = title.trim();
    if (submitting.current || !trimmed || !deadline) return;
    const now = new Date();
    const error = deadlineValidationError(deadlineValue, now);
    setConflict(undefined);
    if (error) { setSubmitError(error); setClock(new Date()); return; }
    const draft = { text: trimmed, durationMinutes: duration, priority, difficulty, deadline: deadlineValue };
    if (!confirmed) {
      const risk = taskPlanningConflict(draft, notes, now, availableMinutes, undefined, planningContext);
      if (risk) { setConflict(risk); return; }
    }
    submitting.current = true;
    onAddTask(draft);
    onClose();
  };
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    saveTask();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // The duration picker uses its own native dialog and handles Escape itself.
    if ((event.target as HTMLElement).closest('dialog')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
    }
    if (event.key !== 'Tab') return;
    const elements = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), [tabindex="0"]'
    ) ?? []).filter(element => element.getClientRects().length > 0);
    const first = elements[0];
    const last = elements[elements.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="pointer-events-auto fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4" onKeyDown={handleKeyDown}>
          <motion.div
            aria-hidden="true"
            className="fixed inset-0 z-[100] bg-black/60 dark:bg-black/75"
            variants={modalBackdropVariants} initial="initial" animate="animate" exit="exit" onClick={requestClose}
          />
          <motion.div
            ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="quick-add-task-title"
            variants={modalContentVariants} initial="initial" animate="animate" exit="exit"
            className="quick-capture relative z-[101] flex max-h-[95dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-serene-border-light bg-white shadow-modal dark:border-serene-border-dark dark:bg-serene-surface-dark sm:max-w-lg sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-serene-border-light/70 px-5 py-3 dark:border-serene-border-dark/70">
              <div className="flex items-center gap-3">
                <div aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl bg-serene-primary/10 text-serene-primary">
                  <Plus className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="quick-add-task-title" className="text-base font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">Quick add</h2>
                </div>
              </div>
              <button type="button" onClick={requestClose} aria-label="Close quick add"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-serene-text-muted hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
              <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
                <div>
                  <label htmlFor="quick-add-task-name" className="mb-1.5 block text-sm font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary">Task name</label>
                  <input id="quick-add-task-name" ref={inputRef} type="text" required value={title} onChange={event => setTitle(event.target.value)}
                    placeholder="What needs to get done?"
                    className="min-h-11 w-full rounded-xl border border-serene-border-light bg-serene-surfaceAlt-light/60 px-3 text-base text-serene-text-primary placeholder:text-serene-text-muted focus:outline-none focus:ring-2 focus:ring-serene-primary/40 dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark/70 dark:text-serene-text-darkPrimary" />
                </div>
                <fieldset>
                  <legend className="mb-1.5 text-sm font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary">Deadline</legend>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DEADLINE_CHOICES.map(option => (
                      <button key={option.value} type="button" aria-pressed={choice === option.value}
                        onClick={() => selectDeadline(option.value)}
                        className={controlClass + ' min-w-0 max-[360px]:px-1 max-[360px]:text-xs ' + (choice === option.value ? selectedClass : idleClass)}>
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-2 items-center gap-2">
                      {choice !== 'custom' && <label htmlFor="quick-add-time" className="text-sm text-[var(--lp-sub)]">Time (optional)</label>}
                      {choice === 'custom' && <input type="date" aria-label="Custom deadline date" required value={deadline}
                        min={newTaskDate(clock).today} onChange={event => { setDeadline(event.target.value); setSubmitError(''); }}
                        className="min-h-11 min-w-0 rounded-lg border border-serene-border-light bg-serene-surfaceAlt-light/60 px-2 text-base text-serene-text-primary focus:outline-serene-primary dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark dark:text-serene-text-darkPrimary [color-scheme:light] dark:[color-scheme:dark]" />}
                      <input id="quick-add-time" type="time" aria-label="Optional deadline time" value={deadlineTime}
                        onChange={event => { setDeadlineTime(event.target.value); setSubmitError(''); }}
                        className="min-h-11 min-w-0 rounded-lg border border-serene-border-light bg-serene-surfaceAlt-light/60 px-2 text-base text-serene-text-primary focus:outline-serene-primary dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark dark:text-serene-text-darkPrimary [color-scheme:light] dark:[color-scheme:dark]" />
                  </div>
                </fieldset>
                {(deadlineError || submitError) && <p role="alert" className="text-sm text-rose-500">{deadlineError || submitError}</p>}
                {duplicateTask && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Same title and deadline.</p>}
                {duplicateTask && onViewExistingTask && <button type="button" className="min-h-11 text-sm font-semibold text-serene-primary underline" onClick={() => {
                  if (window.confirm('Discard this draft and view the existing task?')) onViewExistingTask(duplicateTask.id);
                }}>View existing task</button>}
                <fieldset>
                  <legend className="mb-1.5 text-sm font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary">Priority</legend>
                  <div className="grid grid-cols-2 gap-1.5 min-[400px]:grid-cols-4">
                    {(['urgent', 'high', 'medium', 'low'] as const).map(value => (
                      <button key={value} type="button" aria-pressed={priority === value} onClick={() => setPriority(value)}
                        className={controlClass + ' capitalize ' + (priority === value ? selectedClass : idleClass)}>{value}</button>
                    ))}
                  </div>
                </fieldset>
                <DifficultyPicker value={difficulty} onChange={setDifficulty} />
                <EstimatedDurationPicker minutes={duration} onChange={setDuration} label="Estimated duration" />
              </div>
              <div className="capture-footer flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-serene-border-light px-4 py-2 pb-[max(.5rem,env(safe-area-inset-bottom))] dark:border-serene-border-dark sm:px-5">
                {onOpenFullTasksView && (
                  <button type="button" disabled={!deadline} onClick={() => { onOpenFullTasksView({ text: title.trim(), durationMinutes: duration, priority, difficulty, deadline: deadlineValue }); }}
                    className="flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-semibold text-serene-text-secondary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:text-serene-text-darkSecondary">
                    Full editor <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button type="button" onClick={requestClose} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-serene-text-secondary hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:text-serene-text-darkSecondary dark:hover:bg-white/10">Cancel</button>
                  <button type="submit" disabled={!!deadlineError || !title.trim() || !deadline}
                    className="flex min-h-11 items-center gap-1.5 rounded-xl bg-serene-primary px-4 text-sm font-semibold text-white hover:bg-serene-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary disabled:cursor-not-allowed disabled:opacity-40">
                    <Plus aria-hidden="true" className="h-4 w-4" /> Add Task
                  </button>
                </div>
              </div>
            </form>
            {conflict && <BudgetDecision conflict={conflict} task={title} confirmLabel="Add anyway"
              onCancel={() => setConflict(undefined)} onConfirm={() => saveTask(true)} />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
});
