import type { Capacity, Context } from './types';
import { dateKey } from './types';
import { parseDeadline } from '../taskDeadline';
import { planningDate } from './phaseClock';
import { remaining } from './workload';

/** Completion effort belongs to its recorded completion date. Missing actual time stays unknown. */
export function monthSummary(ctx: Context, days: { day: string; c: Capacity }[]) {
  const dates = new Set(days.map(item => item.day));
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const allocated = new Set(ctx.plan.allocations.filter(a => dates.has(a.date)).map(a => a.taskId));
  const completed = ctx.data.quickNotes.filter(t => t.isDone && t.completedOn && dates.has(t.completedOn) && t.completedOn <= today);
  const known = completed.filter(t => Number.isFinite(t.actualMinutes) && t.actualMinutes! >= 0);
  const pending = ctx.data.quickNotes.filter(t => {
    if (t.isDone || t.pendingReflection) return false;
    const due = parseDeadline(t.deadline, ctx.now);
    return allocated.has(t.id) || !!(due && dates.has(dateKey(due)));
  }).reduce((sum, task) => sum + remaining(task), 0);
  return {
    completedTasks: completed.length,
    actual: known.reduce((sum, task) => sum + task.actualMinutes!, 0),
    missingActual: completed.length - known.length,
    pending,
    available: days.reduce((sum, item) => item.day >= today ? sum + item.c.available : sum, 0),
  };
}
