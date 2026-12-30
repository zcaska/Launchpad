import type { DaySchedule, QuickNote } from '../../types';
import { parseDeadline } from '../taskDeadline';
import { energyFor } from './energy';
import { advance } from './period';
import { phaseWindows, planningDate, planningMinute } from './phaseClock';
import { dateKey, type Capacity, type Context, type Phase } from './types';
import { remaining } from './workload';

/** Midnight does not extend an actual due date, even if Night is still active. */
export function deadlineDay(due: Date, schedule: DaySchedule) {
  const day = planningDate(due, schedule);
  return {
    day,
    minute: (day === dateKey(due) ? 0 : 1440) + due.getHours() * 60 + due.getMinutes()
      + (due.getSeconds() === 59 && due.getMilliseconds() === 999 ? 1 : 0),
  };
}

/** Fixed events retain their calendar dates on disk and in .ics exports. */
export function dayBlocks(ctx: Context, date: string) {
  const end = Math.round(ctx.data.settings.daySchedule.endHour * 60);
  const next = end > 1440 ? advance(date, 1) : undefined;
  return (ctx.plan.blocks ?? []).flatMap(b => {
    if (b.date === date) return b.end <= end - 1440 ? [] : [b];
    if (b.date !== next || b.start + 1440 >= end) return [];
    return [{ ...b, date, start: b.start + 1440, end: b.end + 1440 }];
  }).sort((a, b) => a.start - b.start);
}

function freeMinutes(budget: Capacity, start: number, end: number) {
  return Math.min(budget.available, budget.windows.reduce((sum, w) =>
    sum + Math.max(0, Math.min(w.end, end) - Math.max(w.start, start)), 0));
}

export function phaseSummary(ctx: Context, date: string, budget: Capacity) {
  const schedule = ctx.data.settings.daySchedule;
  const today = planningDate(ctx.now, schedule);
  const minute = planningMinute(ctx.now, schedule);
  const open = new Map(ctx.data.quickNotes.filter(t => !t.isDone && !t.pendingReflection).map(t => [t.id, t]));
  const assigned = ctx.plan.allocations.filter(a => a.date === date).sort((a, b) => a.order - b.order);
  return phaseWindows(schedule).map(({ id, start, end }) => {
    const tasks = assigned.flatMap(a => a.phase === id ? open.get(a.taskId) ?? [] : []);
    return {
      id, start, end, tasks,
      active: date === today && minute >= start && minute < end,
      past: date < today || (date === today && minute >= end),
      available: freeMinutes(budget, start, end),
      planned: tasks.reduce((sum, task) => sum + remaining(task), 0),
    };
  });
}

/** Only a person's own classification connects a task to an energy rating. */
export function energyFit(task: QuickNote, energy: number | undefined) {
  if (energy === undefined || !task.difficulty || energy === 3) return 0;
  const preference = task.difficulty === 'demanding' ? 1 : task.difficulty === 'light' ? -1 : 0;
  return preference * (energy - 3);
}

export function phaseCandidates(ctx: Context, date: string, task: QuickNote, budget: Capacity): Phase[] {
  const duration = remaining(task);
  if (!duration) return [];
  const schedule = ctx.data.settings.daySchedule;
  const due = parseDeadline(task.deadline, ctx.now);
  const deadline = due && deadlineDay(due, schedule);
  if (deadline && deadline.day < date) return [];
  const cutoff = deadline?.day === date ? deadline.minute : Infinity;
  const choices = phaseSummary(ctx, date, budget).flatMap(phase => {
    if (phase.past) return [];
    const end = Math.min(phase.end, cutoff);
    const load = phase.planned - (phase.tasks.some(t => t.id === task.id) ? duration : 0);
    if (phase.available - load < duration || !budget.windows.some(w =>
      Math.min(w.end, end) - Math.max(w.start, phase.start) >= duration)) return [];
    const before = phase.tasks.filter(t => {
      if (t.id === task.id) return false;
      const d = parseDeadline(t.deadline, ctx.now);
      return d && due && d <= due;
    }).reduce((total, t) => total + remaining(t), 0);
    if (freeMinutes(budget, phase.start, end) < before + duration) return [];
    const energy = task.difficulty ? energyFor(ctx.data.energy ?? [], date, phase.id) : undefined;
    return [{ ...phase, fit: energyFit(task, energy), load: load / phase.available }];
  });
  const pressing = task.priority === 'urgent' || (deadline?.day === date && cutoff < 1440);
  choices.sort((a, b) => (pressing ? a.start - b.start : 0) ||
    b.fit - a.fit || a.load - b.load || a.start - b.start);
  return choices.map(p => p.id);
}
