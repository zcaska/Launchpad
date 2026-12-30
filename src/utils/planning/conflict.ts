import type { QuickNote } from '../../types';
import { planningDate } from './phaseClock';
import { parseDeadline } from '../taskDeadline';
import { moveTask } from './board';
import { advance } from './period';
import { capacity, remaining } from './rules';
import { type Context, type Planning } from './types';

export type ScheduleConflict = {
  day: string;
  kind: 'over' | 'late' | 'cutoff' | 'gap' | 'displaced' | 'estimate';
  required: number;
  available: number;
  minutes: number;
  deadline?: Date;
};

/** Evaluate the proposed result without changing a deadline, allocation or estimate. */
export function scheduleConflict(
  ctx: Context, task: QuickNote, day: string, previous?: Context,
): ScheduleConflict | undefined {
  const due = parseDeadline(task.deadline, ctx.now);
  const cutoff = due && planningDate(due, ctx.data.settings.daySchedule);
  const result = capacity(ctx, day);
  const minutes = remaining(task);
  const facts = { day, minutes, required: result.required, available: result.available,
    deadline: due && cutoff === day && task.deadline?.trim() !== cutoff ? due : undefined };
  if (!minutes) return { ...facts, kind: 'estimate' };
  if (due && day > planningDate(due, ctx.data.settings.daySchedule)) return { ...facts, kind: 'late', deadline: due };
  if (result.shortfall > 0) return { ...facts, kind: 'over' };
  if (result.unscheduledIds.includes(task.id)) {
    return { ...facts, kind: cutoff === day && facts.deadline ? 'cutoff' : 'gap' };
  }
  // Inserting a higher-priority task may displace an existing deadline.
  if (previous && result.conflicts) {
    const before = capacity(previous, day);
    if (result.unscheduledIds.some(id => !before.unscheduledIds.includes(id))) {
      return { ...facts, kind: 'displaced' };
    }
  }
}

/** Keep a manual draft flexible. Only suggest an alternative that preserves the buffer. */
export function placementCheck(ctx: Context, task: QuickNote, plan: Planning, target: string) {
  if (ctx.plan.allocations.some(a => a.taskId === task.id && a.date === target)) return;
  const conflict = scheduleConflict({ ...ctx, plan }, task, target, ctx);
  if (!conflict) return;
  if (conflict.kind === 'estimate') return { conflict, alternative: undefined };
  const due = parseDeadline(task.deadline, ctx.now);
  const original = ctx.plan.allocations.find(a => a.taskId === task.id)?.date;
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  // Consider nearby dates first, including an earlier day when the deadline is tight.
  for (let distance = 1; distance <= 6; distance++) {
    for (const day of [advance(target, distance), advance(target, -distance)]) {
      if (day === original || day < today || (due && day > planningDate(due, ctx.data.settings.daySchedule))) continue;
      const alternative = moveTask(ctx, task.id, day);
      const budget = capacity({ ...ctx, plan: alternative }, day);
      if (budget.conflicts || budget.required > budget.target ||
        !budget.slots.some(slot => slot.taskId === task.id)) continue;
      return { conflict, alternative: day };
    }
  }
  return { conflict, alternative: undefined };
}
