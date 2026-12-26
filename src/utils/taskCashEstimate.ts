import type { QuickNote } from '../types';
import { taskValueCents } from './castleEconomy';
import { formatDateKey } from './gamification';

export function formatTaskCashEstimate(
  task: Pick<QuickNote, 'durationMinutes' | 'priority' | 'deadline'> | undefined,
  now: Date,
): string | undefined {
  const cents = taskCashEstimateCents(task, now);
  return cents === undefined ? undefined : `$${(cents / 100).toFixed(2)}`;
}

export function taskCashEstimateCents(
  task: Pick<QuickNote, 'durationMinutes' | 'priority' | 'deadline'> | undefined,
  now: Date,
): number | undefined {
  if (task?.durationMinutes == null) return undefined;

  try {
    return taskValueCents(task.durationMinutes, task.priority ?? 'medium', task.deadline, formatDateKey(now));
  } catch {
    // Older tasks can have an estimate or priority that the economy cannot value.
    return undefined;
  }
}
