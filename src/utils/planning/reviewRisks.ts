import type { QuickNote } from '../../types';
import { planningDate } from './phaseClock';
import { parseDeadline } from '../taskDeadline';
import { periodCapacity } from './rules';
import { type Context } from './types';

export type ReviewRisk = {
  task: QuickNote;
  reason: string;
  action: 'pick' | 'edit' | 'day';
  day: string;
};

/** Include obligations outside the draft diff, even when the proposal placed nothing. */
export function reviewRisks(ctx: Context, unplaced: Record<string, string> = {}): ReviewRisk[] {
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const allocations = new Map(ctx.plan.allocations.map((a) => [a.taskId, a]));
  const excluded = new Set(ctx.excluded);
  const candidates = ctx.data.quickNotes.flatMap((task) => {
    if (task.isDone || task.pendingReflection) return [];
    const due = parseDeadline(task.deadline, ctx.now);
    const cutoff = due && planningDate(due, ctx.data.settings.daySchedule);
    const item = allocations.get(task.id);
    const urgent = task.priority === 'urgent';
    const omitted = Object.prototype.hasOwnProperty.call(unplaced, task.id);
    if (!urgent && !due) return [];
    if (!urgent && !item && !omitted && cutoff && cutoff > today) return [];
    const day = item?.date ?? cutoff ?? today;
    return [{ task, due, cutoff, item, urgent, omitted, day: day < today ? today : day }];
  });
  const dates = [...new Set(candidates.map((c) => c.day))];
  const blocked = new Set(periodCapacity(ctx, dates).flatMap(({ c }) => c.unscheduledIds));
  const risks: ReviewRisk[] = [];
  candidates.sort(
    (a, b) =>
      (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity) || Number(b.urgent) - Number(a.urgent),
  );
  for (const { task, due, cutoff, item, urgent, omitted, day } of candidates) {
    const late = due && due <= ctx.now;
    const afterDeadline = item && cutoff && item.date > cutoff;
    const noSlot = blocked.has(task.id);
    const unplanned = !item || item.date < today;
    if (!late && !afterDeadline && !noSlot && !(unplanned && (urgent || omitted || cutoff === today)))
      continue;

    let when = '';
    if (due) {
      const date =
        cutoff === today ? 'today' : due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      const time = task.deadline?.includes(':')
        ? ' at ' +
          due.toLocaleTimeString(undefined, {
            hour: 'numeric',
            minute: '2-digit',
            hour12: ctx.data.settings.clockFormat === '12h',
          })
        : '';
      when = date + time;
    }
    const reason = late
      ? 'Overdue · ' + when
      : afterDeadline
        ? 'Scheduled after deadline · due ' + when
        : noSlot && due
          ? 'No time before ' + when
          : noSlot
            ? 'Urgent · no open slot'
            : excluded.has(task.id)
              ? 'Skipped in this draft'
              : omitted
                ? 'No fit in selected dates'
                : 'Unplanned';
    risks.push({
      task,
      day,
      reason: reason + (!late && !afterDeadline && !noSlot && when ? ' · due ' + when : ''),
      action: late ? 'edit' : item?.locked || (item && noSlot && !afterDeadline) ? 'day' : 'pick',
    });
  }
  return risks;
}
