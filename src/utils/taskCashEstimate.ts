import type { QuickNote } from '../types';
import { taskValueCents } from './castleEconomy';

export const CASH_ESTIMATE_LABEL = 'Estimated reward if completed now';
type EstimatedTask = Pick<QuickNote, 'durationMinutes' | 'priority' | 'deadline' | 'difficulty' | 'partialMinutes'>;

export function formatTaskCashEstimate(
  task: EstimatedTask | undefined,
  now: Date,
): string | undefined {
  const cents = taskCashEstimateCents(task, now);
  return cents === undefined ? undefined : `$${(cents / 100).toFixed(2)}`;
}

export function taskCashEstimateCents(
  task: EstimatedTask | undefined,
  now: Date,
): number | undefined {
  if (task?.durationMinutes == null) return undefined;

  try {
    const value = (minutes: number) => taskValueCents(minutes, task.priority ?? 'medium', task.deadline, now, task.difficulty);
    const total = value(task.durationMinutes);
    return task.partialMinutes ? Math.max(0, total - value(task.partialMinutes)) : total;
  } catch {
    // Older tasks can have an estimate or priority that the economy cannot value.
    return undefined;
  }
}
