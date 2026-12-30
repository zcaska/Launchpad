import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { QuickNote } from '../../types';
import { loggedMinutes } from '../../utils/planning/rules';
import { parseDeadline } from '../../utils/taskDeadline';
import { minutes as duration } from '../Plan/format';
import type { DurationUnit } from '../Common/DurationDial';
import { CombinedDurationDial } from '../Common/CombinedDurationDial';

interface ActualTimeDialogProps {
  tasks: QuickNote[];
  onSave: (minutes: Record<string, number>) => void;
  onCancel: () => void;
  maxMinutes?: number;
  description?: string;
  submitLabel?: string;
  /** For partial logs, compare estimate against prior logged time plus this entry. */
  progressBaseline?: { estimate: number; logged: number };
  /** Actual completion time, used only to report completion against a known deadline. */
  completedAt?: number;
}

type DurationFields = Record<DurationUnit, string>;

const emptyDuration: DurationFields = { hours: '', minutes: '' };

function deadlineResult(deadline?: string, completedAt?: number) {
  if (!deadline || completedAt === undefined || !Number.isFinite(completedAt)) return;
  const due = parseDeadline(deadline, new Date(completedAt));
  if (!due) return;
  const difference = due.getTime() - completedAt;
  const margin = Math.floor(Math.abs(difference) / 60_000);
  if (!deadline.includes(':') || !margin || margin >= 1440) {
    return difference >= 0 ? 'On time' : 'Past deadline';
  }
  return duration(margin) + (difference >= 0 ? ' early' : ' late');
}

// Completed tasks include earlier progress. Only flag newly reported time.
export function needsTimeCheck(task: QuickNote, total: number) {
  const recorded = loggedMinutes(task);
  const additional = total - recorded;
  return additional > 12 * 60 || (additional >= 180 && !!task.durationMinutes && additional >= 5 * task.durationMinutes);
}

function totalMinutes({ hours, minutes }: DurationFields): number | undefined {
  if (hours === '' && minutes === '') return undefined;
  return Number(hours) * 60 + Number(minutes);
}

function durationError(fields: DurationFields, minimum: number, maximum: number) {
  const value = totalMinutes(fields);
  if (maximum < minimum) return 'There is no remaining time available to record.';
  if (Number(fields.minutes) > 59) return 'Enter minutes from 0 to 59.';
  if (value === undefined || value === 0) return 'Select a duration of at least one minute.';
  if (value < minimum) return `Enter at least ${minimum} minutes to include the time already recorded.`;
  if (!Number.isSafeInteger(value) || value > maximum) return `Enter no more than ${maximum} minutes.`;
  return '';
}

export function ActualTimeDialog({
  tasks,
  onSave,
  onCancel,
  maxMinutes = 525600,
  description = 'Enter the time you spent on each task. Your reflection comes next.',
  submitLabel = 'Continue to reflection',
  progressBaseline,
  completedAt,
}: ActualTimeDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<Partial<Record<string, DurationFields>>>(() =>
    Object.fromEntries(tasks.flatMap(task => task.actualMinutes == null ? [] : [[task.id, {
      hours: String(Math.floor(task.actualMinutes / 60)),
      minutes: String(task.actualMinutes % 60),
    }]])),
  );
  const [submitted, setSubmitted] = useState(false);
  const [confirmed, setConfirmed] = useState<Record<string, number>>({});
  const submitting = useRef(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setSubmitted(true);
    const result: Record<string, number> = {};
    for (const task of tasks) {
      const fields = values[task.id] ?? emptyDuration;
      const value = totalMinutes(fields);
      if (value === undefined || durationError(fields, Math.max(1, Math.ceil(loggedMinutes(task))), maxMinutes)) return;
      if (needsTimeCheck(task, value) && confirmed[task.id] !== value) {
        dialog.current?.querySelector<HTMLInputElement>('[data-time-check]:not(:checked)')?.focus();
        return;
      }
      result[task.id] = value;
    }
    submitting.current = true;
    // Failed progress writes leave this dialog mounted for a retry.
    requestAnimationFrame(() => { submitting.current = false; });
    onSave(result);
  };

  return (
    <dialog
      ref={dialog}
      data-task-dialog
      aria-labelledby="actual-time-title"
      aria-describedby="actual-time-description"
      onCancel={event => { event.preventDefault(); onCancel(); }}
      className="lp-time-entry fixed inset-0 m-auto w-[min(94vw,32rem)] max-w-none rounded-2xl border border-serene-border-light bg-serene-surface-light p-4 text-serene-text-primary shadow-2xl backdrop:bg-stone-950/65 dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary sm:p-6"
    >
      <form onSubmit={handleSubmit}>
        <h2 id="actual-time-title" className="text-xl font-bold">Actual time</h2>
        <p id="actual-time-description" className="mt-2 text-sm text-serene-text-muted dark:text-serene-text-darkMuted">{description}</p>
        <div className="mt-5 max-h-[min(58dvh,32rem)] space-y-5 overflow-y-auto">
          {tasks.map(task => {
            const fields = values[task.id] ?? emptyDuration;
            const value = totalMinutes(fields);
            const hours = Number(fields.hours);
            const minutes = Number(fields.minutes);
            const recordedMinutes = loggedMinutes(task);
            const minimum = Math.max(1, Math.ceil(recordedMinutes));
            const estimate = task.durationMinutes;
            const comparisonEstimate = progressBaseline?.estimate ?? estimate;
            const difference = value !== undefined && comparisonEstimate && comparisonEstimate > 0 &&
              !durationError(fields, minimum, maxMinutes)
              ? value + (progressBaseline?.logged ?? 0) - comparisonEstimate : undefined;
            const timelyMessage = deadlineResult(task.deadline, completedAt);
            const canUseEstimate = estimate != null && Number.isSafeInteger(estimate)
              && estimate >= Math.max(minimum, task.actualMinutes ?? 0, value ?? 0) && estimate <= maxMinutes;
            const error = (submitted || maxMinutes < minimum) && durationError(fields, minimum, maxMinutes);
            const select = (unit: DurationUnit, next: string) => setValues(current => ({
              ...current,
              [task.id]: { ...emptyDuration, ...current[task.id], [unit]: next },
            }));

            return (
              <fieldset key={task.id} className="min-w-0 rounded-xl border border-serene-border-light px-3 pb-3 dark:border-serene-border-dark">
                <legend className="max-w-full break-words px-1 text-sm font-semibold">
                  {task.text}{recordedMinutes ? ` (${recordedMinutes} minutes already recorded)` : ''}
                </legend>
                {canUseEstimate && (
                  <div className="mt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setValues(current => ({
                        ...current,
                        [task.id]: { hours: String(Math.floor(estimate / 60)), minutes: String(estimate % 60) },
                      }))}
                      className="min-h-11 rounded-lg px-3 text-sm font-semibold text-serene-primary dark:text-serene-primary-dark underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      Use estimate · {estimate}m
                    </button>
                  </div>
                )}
                <output className="mt-2 block text-center text-sm font-semibold tabular-nums">
                  {value === undefined ? 'No duration selected' : `${hours} h ${minutes} min`}
                </output>
                {(difference !== undefined || timelyMessage) && (
                  <p className="mt-1 text-center text-sm tabular-nums text-[var(--lp-sub)]">
                    {timelyMessage}
                    {timelyMessage && difference !== undefined && ' · '}
                    {difference !== undefined && (
                      <span className={difference > 0 ? 'text-amber-800 dark:text-amber-300' : undefined}>
                        {difference > 0 ? duration(difference) + ' over estimate'
                          : difference < 0 ? duration(-difference) + (progressBaseline ? ' left' : ' under estimate')
                          : progressBaseline ? 'Estimate reached' : 'On estimate'}
                      </span>
                    )}
                    {difference !== undefined && comparisonEstimate && difference >= Math.max(15, comparisonEstimate / 4) && (
                      <span className="mt-1 block text-xs">
                        {progressBaseline ? 'Check what’s left.' : 'Next time, check at ' + duration(Math.ceil(comparisonEstimate / 2)) + '.'}
                      </span>
                    )}
                  </p>
                )}
                {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
                {value !== undefined && !error && needsTimeCheck(task, value) && (
                  <label className="mt-2 flex min-h-11 items-center gap-3 rounded-lg bg-amber-500/10 p-3 text-sm">
                    <input type="checkbox" data-time-check checked={confirmed[task.id] === value}
                      onChange={event => {
                        const accepted = event.target.checked;
                        setConfirmed(previous => ({ ...previous, [task.id]: accepted ? value : 0 }));
                      }} />
                    I meant to enter {hours} h {minutes} min{recordedMinutes ? ' in total' : ''}.
                  </label>
                )}
                <div className="mt-3 flex justify-center">
                  <CombinedDurationDial
                    hours={fields.hours}
                    minutes={fields.minutes}
                    maxHours={Math.floor((maxMinutes - minutes) / 60)}
                    maxMinutes={maxMinutes - hours * 60}
                    onHoursChange={next => select('hours', next)}
                    onMinutesChange={next => select('minutes', next)}
                  />
                </div>
              </fieldset>
            );
          })}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="min-h-11 rounded-lg px-3 py-2 text-sm font-semibold">Cancel</button>
          <button type="submit" className="min-h-11 rounded-lg bg-serene-primary px-4 py-2 text-sm font-semibold text-white">{submitLabel}</button>
        </div>
      </form>
    </dialog>
  );
}
