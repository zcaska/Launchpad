import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, X, ArrowRight } from '@phosphor-icons/react';
import { modalBackdropVariants, modalContentVariants } from '../../utils/motion';
import type { QuickNote } from '../../types';
import { deadlineValidationError, taskPlanningWarnings, findDuplicateTask } from '../Tasks/taskPlanning';
import { EstimatedDurationPicker } from '../Common/EstimatedDurationPicker';

export type QuickTaskDraft = { text: string; durationMinutes: number; priority: 'low' | 'medium' | 'high'; deadline?: string };

export interface QuickAddTaskModalProps {
  isOpen: boolean;
  notes?: QuickNote[];
  availableMinutes?: number;
  onClose: () => void;
  onViewExistingTask?: (taskId: string) => void;
  onAddTask: (task: QuickTaskDraft) => void;
  onOpenFullTasksView?: (draft: QuickTaskDraft) => void;
}

type Priority = 'low' | 'medium' | 'high';
type DeadlineChoice = 'today' | 'tomorrow' | 'undated' | 'custom';

const DEADLINE_CHOICES: { value: DeadlineChoice; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'undated', label: 'Undated' },
  { value: 'custom', label: 'Custom' },
];

function localDeadlineDay(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (value: number) => String(value).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

const controlClass = 'min-h-11 rounded-lg border px-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-serene-primary';
const selectedClass = 'border-serene-primary bg-serene-primary/15 text-serene-primary dark:text-serene-primary-dark';
const idleClass = 'border-serene-border-light bg-serene-surfaceAlt-light/40 text-serene-text-secondary hover:border-serene-primary dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark/40 dark:text-serene-text-darkSecondary';

export const QuickAddTaskModal: React.FC<QuickAddTaskModalProps> = React.memo(({
  isOpen, onClose, onAddTask, onOpenFullTasksView, notes = [], availableMinutes, onViewExistingTask,
}) => {
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [priority, setPriority] = useState<Priority>('medium');
  const [choice, setChoice] = useState<DeadlineChoice>('undated');
  const [deadline, setDeadline] = useState('');
  const [clock, setClock] = useState(() => new Date());
  const [submitError, setSubmitError] = useState('');
  const submitting = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!isOpen || !mounted) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    submitting.current = false;
    setSubmitError('');
    setClock(new Date());
    setTitle('');
    setDuration(30);
    setPriority('medium');
    setChoice('undated');
    setDeadline('');
    inputRef.current?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, [isOpen, mounted]);

  useEffect(() => {
    if (!isOpen) return;
    const refresh = () => setClock(new Date());
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); };
  }, [isOpen]);

  const requestClose = () => {
    const dirty = !!title.trim() || duration !== 30 || priority !== 'medium' || choice !== 'undated' || !!deadline;
    if (!dirty || window.confirm('Discard this unsaved task draft?')) onClose();
  };
  const deadlineError = deadlineValidationError(deadline, clock);
  const duplicateTask = findDuplicateTask({ text: title, deadline: deadline || undefined }, notes, clock);
  const warnings = taskPlanningWarnings({ text: title, durationMinutes: duration, deadline: deadline || undefined }, notes, clock, availableMinutes);

  const selectDeadline = (value: DeadlineChoice) => {
    setChoice(value);
    setSubmitError('');
    if (value === 'today' || value === 'tomorrow') setDeadline(localDeadlineDay(value === 'today' ? 0 : 1));
    else if (value === 'undated') setDeadline('');
    else setDeadline(current => /^\d{4}-\d{2}-\d{2}$/.test(current) ? `${current}T23:59` : current);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (submitting.current || !trimmed || (choice === 'custom' && !deadline)) return;
    const error = deadlineValidationError(deadline, new Date());
    if (error) { setSubmitError(error); setClock(new Date()); return; }
    submitting.current = true;
    onAddTask({ text: trimmed, durationMinutes: duration, priority, deadline: deadline || undefined });
    onClose();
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
            aria-describedby="quick-add-task-description"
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
                  <p id="quick-add-task-description" className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Choose when it’s due, or leave it undated.</p>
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
                  <div className="grid grid-cols-2 gap-1.5 min-[400px]:grid-cols-4">
                    {DEADLINE_CHOICES.map(option => (
                      <button key={option.value} type="button" aria-pressed={choice === option.value}
                        onClick={() => selectDeadline(option.value)}
                        className={controlClass + ' ' + (choice === option.value ? selectedClass : idleClass)}>
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-serene-text-muted dark:text-serene-text-darkMuted">
                    {choice === 'undated' ? 'Find it in Tasks → Undated. Today’s budget stays the same.' : choice === 'custom' ? 'Choose a date and time.' : 'Due at the end of the selected local day.'}
                  </p>
                  {choice === 'custom' && (
                    <input type="datetime-local" aria-label="Custom deadline date and time" required value={deadline}
                      min={clock.getFullYear() + '-' + String(clock.getMonth() + 1).padStart(2, '0') + '-' + String(clock.getDate()).padStart(2, '0') + 'T00:00'}
                      onChange={event => { setDeadline(event.target.value); setSubmitError(''); }}
                      className="mt-2 min-h-11 w-full rounded-lg border border-serene-border-light bg-serene-surfaceAlt-light/60 px-3 text-base text-serene-text-primary focus:outline-serene-primary dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark dark:text-serene-text-darkPrimary [color-scheme:light] dark:[color-scheme:dark]" />
                  )}
                </fieldset>
                {(deadlineError || submitError) && <p role="alert" className="text-sm text-rose-500">{deadlineError || submitError}</p>}
                {warnings.map(warning => <p key={warning} role="status" className="text-sm text-amber-700 dark:text-amber-300">{warning}</p>)}
                {duplicateTask && onViewExistingTask && <button type="button" className="min-h-11 text-sm font-semibold text-serene-primary underline" onClick={() => {
                  if (window.confirm('Discard this draft and view the existing task?')) onViewExistingTask(duplicateTask.id);
                }}>View existing task</button>}
                <fieldset>
                  <legend className="mb-1.5 text-sm font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary">Priority</legend>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'medium', 'high'] as const).map(value => (
                      <button key={value} type="button" aria-pressed={priority === value} onClick={() => setPriority(value)}
                        className={controlClass + ' capitalize ' + (priority === value ? selectedClass : idleClass)}>{value}</button>
                    ))}
                  </div>
                </fieldset>
                <EstimatedDurationPicker minutes={duration} onChange={setDuration} label="Estimated duration" />
              </div>
              <div className="capture-footer flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-serene-border-light px-4 py-2 pb-[max(.5rem,env(safe-area-inset-bottom))] dark:border-serene-border-dark sm:px-5">
                {onOpenFullTasksView && (
                  <button type="button" onClick={() => { onOpenFullTasksView({ text: title.trim(), durationMinutes: duration, priority, deadline: deadline || undefined }); }}
                    className="flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-semibold text-serene-text-secondary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:text-serene-text-darkSecondary">
                    Full editor <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button type="button" onClick={requestClose} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-serene-text-secondary hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:text-serene-text-darkSecondary dark:hover:bg-white/10">Cancel</button>
                  <button type="submit" disabled={!!deadlineError || !title.trim() || (choice === 'custom' && !deadline)}
                    className="flex min-h-11 items-center gap-1.5 rounded-xl bg-serene-primary px-4 text-sm font-semibold text-white hover:bg-serene-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary disabled:cursor-not-allowed disabled:opacity-40">
                    <Plus aria-hidden="true" className="h-4 w-4" /> Add Task
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
});
