import type { QuickNote } from '../../types';
import { parseDeadline } from '../taskDeadline';
import { dayBlocks, deadlineDay } from './phases';
import { phaseWindows, planningDate, planningMinute } from './phaseClock';
import { remaining } from './rules';
import { dateKey, type Capacity, type Context } from './types';

const minute = (d: Date) => d.getHours() * 60 + d.getMinutes();

export function remainingMeetings(ctx: Context) {
  const schedule = ctx.data.settings.daySchedule;
  const today = planningDate(ctx.now, schedule);
  const current = planningMinute(ctx.now, schedule);
  return dayBlocks(ctx, today).filter(b => b.end > current);
}

/** Reserve the latest feasible uninterrupted slots for the rest of the queue.
 * Only constrain the lead task when the queue already fits in its current order.
 */
function nextCutoff(ctx: Context, budget: Capacity, task: QuickNote) {
  const schedule = ctx.data.settings.daySchedule;
  const day = planningDate(ctx.now, schedule);
  if (schedule.endHour > 24 || ctx.plan.allocations.some(a => a.phase && a.date === day))
    return Infinity;
  if (budget.slots[0]?.taskId !== task.id || budget.slots.length < 2 || budget.conflicts) return 1440;
  const tasks = new Map(ctx.data.quickNotes.map((t) => [t.id, t]));
  let end = 1440;
  const today = dateKey(ctx.now);
  const reversed = [...budget.windows].reverse();
  for (const slot of budget.slots.slice(1).reverse()) {
    const due = tasks.get(slot.taskId)?.deadline;
    const cutoff = parseDeadline(due, ctx.now);
    if (cutoff && dateKey(cutoff) === today && due?.trim() !== today) end = Math.min(end, minute(cutoff));
    const duration = slot.end - slot.start;
    const gap = reversed.find((w) => Math.min(end, w.end) - duration >= w.start);
    if (!gap) return 1440;
    end = Math.min(end, gap.end) - duration;
  }
  return end;
}

export function timeHorizon(
  ctx: Context,
  budget: Capacity,
  task?: QuickNote,
  focusStart?: number,
  featuredMeetingId?: string,
) {
  const { now } = ctx;
  const { windows, available } = budget;
  const schedule = ctx.data.settings.daySchedule;
  const today = planningDate(now, schedule);
  const current = planningMinute(now, schedule);
  const next = remainingMeetings(ctx).find((block) => block.id !== featuredMeetingId);
  if (!task || task.isDone) return { current, next };

  // Focus is a transient projection. It never writes time or counts timer history.
  const elapsed = focusStart === undefined ? 0 : Math.max(0, Math.floor((+now - focusStart) / 60_000));
  const estimate = remaining(task);
  const needed = Math.max(0, estimate - elapsed);
  const due = parseDeadline(task.deadline, now);
  const overdue = !!due && due <= now;
  const deadline = due && deadlineDay(due, schedule);
  const cutoff = overdue ? 0 : deadline?.day === today ? deadline.minute : Infinity;
  const placement = ctx.plan.allocations.find(a => a.date === today && a.taskId === task.id);
  const phase = phaseWindows(schedule).find(p => p.id === placement?.phase && p.end > current);
  const nextStart = Math.min(phase?.end ?? Infinity, nextCutoff(ctx, budget, task));
  const openings = windows
    .map((w) => ({
      start: Math.max(w.start, current, phase?.start ?? 0),
      end: Math.min(w.end, cutoff, nextStart),
    }))
    .filter((w) => w.end > w.start);
  const size = (w: { start: number; end: number }) => w.end - w.start;
  // An availability override caps work but does not shift a deadline or
  // shorten the clock interval in which the task could be attempted.
  const fit = openings.find((w) => size(w) >= needed && needed <= available);
  const longest = openings.reduce((length, w) => Math.max(length, size(w)), 0);
  const openMinutes = fit ? size(fit) : Math.min(longest, available);
  const work = {
    overdue,
    elapsed,
    estimate,
    halfway: focusStart !== undefined && estimate >= 10 && elapsed === Math.ceil(estimate / 2),
    overrun: Math.max(0, elapsed - estimate),
    needed,
    openMinutes,
    margin: openMinutes - needed,
    start: fit?.start,
    latest: fit && fit.end - needed,
    capped: available < needed && available < longest,
    later: !!fit && fit.start > current,
  };
  return { current, next, work };
}
