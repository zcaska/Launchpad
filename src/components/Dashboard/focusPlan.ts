import type { QuickNote } from '../../types';
import { parsePeriodDeadline } from '../../utils/taskPeriod';

// An invitation to pick work, never an implicit change to a deadline or budget.
export function collectLooseEnds(tasks: QuickNote[], now: Date) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let undated = 0;
  let overdue = 0;
  let latest: QuickNote | undefined;
  let oldestDue: QuickNote | undefined;
  let firstDue = Infinity;
  for (const task of tasks) {
    if (task.isDone) continue;
    const due = parsePeriodDeadline(task.deadline, now);
    if (!due) {
      undated++;
      if (!latest || task.createdAt > latest.createdAt) latest = task;
    } else if (due < midnight) {
      overdue++;
      if (due.getTime() < firstDue) {
        firstDue = due.getTime();
        oldestDue = task;
      }
    }
  }
  return { undated, overdue, candidate: oldestDue ?? latest };
}
