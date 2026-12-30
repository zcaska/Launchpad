import type { QuickNote } from '../../types';

const positive = (value: number | undefined) => (Number.isFinite(value) ? Math.max(0, value!) : 0);
const estimate = (task: QuickNote) => positive(task.durationMinutes) || 30;

/** All manually reported work, paid or ordinary; timer seconds are excluded. */
export function loggedMinutes(task: QuickNote): number {
  const unique = new Map<string, number>();
  for (const entry of [...(task.pendingProgress ?? []), ...(task.workLog ?? [])]) {
    if (entry && typeof entry.id === 'string' && entry.id && Number.isSafeInteger(entry.minutes) && entry.minutes > 0) {
      const key = `${entry.date}:${entry.id}`;
      if (!unique.has(key)) unique.set(key, entry.minutes);
    }
  }
  return positive(task.partialMinutes) + [...unique.values()].reduce((sum, minutes) => sum + minutes, 0);
}

/** Manual partial entries are the work record; timer seconds are not manual work. */
export function remaining(task: QuickNote): number {
  if (task.isDone) return 0;
  const worked = loggedMinutes(task);
  return Math.max(0, estimate(task) - worked);
}
