import { useId, type RefObject } from 'react';
import { CheckCircle, Circle, PencilSimple, NoteBlank, X } from '@phosphor-icons/react';
import type { QuickNote } from '../../types';
import { formatElapsed } from '../../utils/focusTimer';
import { loggedMinutes, remaining } from '../../utils/planning/rules';
import { sumSubtaskMinutes } from '../../utils/estimatedDuration';
import { CASH_ESTIMATE_LABEL, formatTaskCashEstimate } from '../../utils/taskCashEstimate';
import { formatTaskCountdown, parseTaskDeadline } from '../../utils/taskUrgency';
import { formatEventDuration, formatEventTime, isSafeUrl } from '../../utils/textFormatting';
import { SafeDescription } from '../Common/SafeDescription';
import { TaskLinks } from './TaskLinks';
import { TaskDialog, type TaskDialogTrigger } from './TaskDialog';

interface TaskPreviewPopUpProps {
  task: QuickNote;
  now: Date;
  clockFormat: '12h' | '24h';
  castleActive?: boolean;
  returnFocus: TaskDialogTrigger | null;
  fallbackFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
  onEdit: () => void;
  onReflectProgress?: () => void;
  onCommitToday?: () => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function TaskPreviewPopUp({
  task, now, clockFormat, castleActive, returnFocus, fallbackFocus, onClose, onEdit, onReflectProgress, onCommitToday,
}: TaskPreviewPopUpProps) {
  const titleId = useId();
  const deadline = parseTaskDeadline(task.deadline, now);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(task.deadline?.trim() ?? '');
  const deadlineTime = deadline && !dateOnly ? formatEventTime(deadline, clockFormat) : '';
  const createdAt = new Date(task.createdAt);
  const subtasks = task.subtasks ?? [];
  const completedSubtasks = subtasks.filter((subtask) => subtask.isDone).length;
  const subtaskTotalMinutes = sumSubtaskMinutes(subtasks);
  const effectiveDuration = subtaskTotalMinutes ?? task.durationMinutes;
  const cashEstimate = castleActive ? formatTaskCashEstimate({ ...task, durationMinutes: effectiveDuration }, now) : undefined;
  const links = task.attachedUrls?.filter((link) => isSafeUrl(link.url));

  return (
    <TaskDialog
      titleId={titleId}
      returnFocus={returnFocus}
      fallbackFocus={fallbackFocus}
      onClose={onClose}
      className="task-preview fixed inset-0 m-auto w-[calc(100%_-_1.5rem)] max-w-lg overflow-hidden rounded-2xl border shadow-modal"
    >
      <div className="task-preview__layout flex max-h-[min(86dvh,48rem)] flex-col">
        <header className="task-preview__header flex shrink-0 items-center justify-between gap-3 py-1.5 pl-4 pr-2 sm:pl-5">
          <h2 id={titleId} className="flex items-center gap-2 text-sm font-semibold"><NoteBlank size={18} aria-hidden="true" />Task details</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task details"
            className="task-preview__close grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="task-preview__body min-h-0 space-y-4 overflow-y-auto overscroll-contain">
          <h3 data-priority={task.priority} className="task-preview__title text-xl font-semibold leading-snug [overflow-wrap:anywhere] sm:text-2xl">{task.text}</h3>
          <dl className="grid grid-cols-2 border-y text-sm">
            <div>
              <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Status</dt>
              <dd className="font-semibold">{task.isDone ? 'Completed' : 'Pending'}</dd>
            </div>
            <div>
              <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Priority</dt>
              <dd className="font-semibold capitalize">{task.priority ?? 'Unspecified'}</dd>
            </div>
            <div>
              <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">
                Estimate{subtaskTotalMinutes != null ? ' (sum of subtasks)' : ''}
              </dt>
              <dd className="font-semibold tabular-nums">{effectiveDuration == null ? 'Unspecified' : formatEventDuration(effectiveDuration)}</dd>
            </div>
            {cashEstimate && (
              <div>
                <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Estimated cash value</dt>
                <dd title={CASH_ESTIMATE_LABEL} className="font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">{cashEstimate}</dd>
                <dd className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Earnings use the actual time you report.</dd>
              </div>
            )}
            {task.actualMinutes != null && (
              <div>
                <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Actual time</dt>
                <dd className="font-semibold tabular-nums">{formatEventDuration(task.actualMinutes)}</dd>
              </div>
            )}
            {!task.isDone && loggedMinutes(task) > 0 && (
              <div>
                <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Progress</dt>
                <dd className="font-semibold tabular-nums">{formatEventDuration(loggedMinutes(task))} logged · {remaining(task) ? formatEventDuration(remaining(task)) + ' left' : 'Update estimate'}</dd>
              </div>
            )}
            {task.timeSpentSeconds != null && task.actualMinutes == null && (
              <div>
                <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Time logged</dt>
                <dd className="font-semibold tabular-nums">{formatElapsed(task.timeSpentSeconds)}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Deadline</dt>
              <dd className="font-semibold tabular-nums">
                {deadline ? dateFormat.format(deadline) : 'No deadline'}
                {deadlineTime && <> · {deadlineTime}</>}
                {deadline && !task.isDone && (
                  <span className="block text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">
                    {formatTaskCountdown(task, now)}
                  </span>
                )}
              </dd>
            </div>
            {Number.isFinite(createdAt.getTime()) && (
              <div>
                <dt className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Created</dt>
                <dd className="font-semibold tabular-nums">{dateFormat.format(createdAt)}</dd>
              </div>
            )}
          </dl>

          {task.description && (
            <section className="space-y-1">
              <h4 className="text-sm font-bold">Description</h4>
              <SafeDescription text={task.description} className="text-sm leading-relaxed [overflow-wrap:anywhere]" />
            </section>
          )}

          {subtasks.length > 0 && (
            <section className="space-y-1">
              <h4 className="text-sm font-bold">Checklist ({completedSubtasks}/{subtasks.length})</h4>
              <ul className="divide-y divide-serene-border-light text-sm dark:divide-serene-border-dark">
                {subtasks.map((subtask) => (
                  <li key={subtask.id} className="flex items-start gap-2 py-2">
                    {subtask.isDone
                      ? <CheckCircle size={16} className="mt-0.5 shrink-0 text-serene-primary dark:text-serene-primary-dark" aria-hidden="true" />
                      : <Circle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />}
                    <span className="sr-only">{subtask.isDone ? 'Completed: ' : 'Pending: '}</span>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{subtask.text}</span>
                    {subtask.durationMinutes ? (
                      <span className="shrink-0 text-xs tabular-nums text-serene-text-secondary dark:text-serene-text-darkSecondary">
                        {formatEventDuration(subtask.durationMinutes)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!!links?.length && (
            <section className="space-y-1">
              <h4 className="text-sm font-bold">Attached links</h4>
              <TaskLinks links={links} />
            </section>
          )}
        </div>

        <footer className="task-preview__footer flex shrink-0 flex-wrap justify-end gap-2 p-2.5 sm:px-5">
          {onCommitToday && <button type="button" onClick={onCommitToday} className="mr-auto min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/10">Commit for today</button>}
          {onReflectProgress && <button type="button" onClick={onReflectProgress} className="mr-auto min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/10">Log progress</button>}
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/10">Close</button>
          <button type="button" onClick={onEdit} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-serene-primary px-3 text-sm font-semibold text-white hover:bg-serene-primary-hover">
            <PencilSimple size={16} aria-hidden="true" /> Edit task
          </button>
        </footer>
      </div>
    </TaskDialog>
  );
}
