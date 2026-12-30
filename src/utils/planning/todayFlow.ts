import type { QuickNote } from '../../types';
import { parseDeadline } from '../taskDeadline';
import { energyFor } from './energy';
import { recommendPhase } from './rules';
import { energyFit, phaseSummary } from './phases';
import { planningDate, planningMinute } from './phaseClock';
import { remaining } from './workload';
import { remainingMeetings } from './horizon';
import type { Capacity, Context } from './types';

/** A phase is a flexible target. Only the person can move a placement or change focus. */
export function todayFlow(
  tasks: QuickNote[],
  now: Date,
  selected: string | null,
  paused: string | undefined,
  horizon?: { ctx: Context; budget: Capacity },
) {
  const ctx = horizon?.ctx;
  const schedule = ctx?.data.settings.daySchedule;
  const date = schedule ? planningDate(now, schedule) : '';
  const minute = schedule ? planningMinute(now, schedule) : 0;
  const phases = horizon ? phaseSummary(horizon.ctx, date, horizon.budget) : [];
  const current = phases.find(p => p.active);
  const energy = current && ctx ? energyFor(ctx.data.energy ?? [], date, current.id) : undefined;
  const phaseOf = new Map(phases.flatMap(p => p.tasks.map(t => [t.id, p] as const)));
  const explicit = tasks.find(t => t.id === selected) ?? tasks.find(t => t.id === paused);
  const meeting = ctx && remainingMeetings(ctx).some(b => b.start <= minute);
  const ready: QuickNote[] = [];
  const later: QuickNote[] = [];
  const earlier: QuickNote[] = [];
  // Hard deadlines that are close enough to affect this choice always win.
  const urgency = (t: QuickNote) => {
    const due = parseDeadline(t.deadline, now);
    if (due && due.getTime() - now.getTime() <= 60000 * Math.max(remaining(t), (current?.end ?? minute) - minute))
      return due.getTime() - now.getTime();
    return t.priority === 'urgent' ? Number.MAX_SAFE_INTEGER : Infinity;
  };
  for (const task of tasks) {
    const phase = phaseOf.get(task.id);
    // A phase target cannot defer an imminent deadline. Leave the saved
    // assignment untouched, including the option to move an earlier task.
    if (phase?.past) earlier.push(task);
    if (urgency(task) < Number.MAX_SAFE_INTEGER) ready.push(task);
    else if (!phase || phase.active) ready.push(task);
    else if (!phase.past) later.push(task);
  }
  const byPhase = (a: QuickNote, b: QuickNote) => phaseOf.get(a.id)!.start - phaseOf.get(b.id)!.start;
  later.sort(byPhase);
  const gap = horizon?.budget.windows.find(w => w.start <= minute && minute < w.end);
  const fits = (task: QuickNote) => !gap || remaining(task) <= Math.min(gap.end, current?.end ?? gap.end) - minute;
  const energyOrder = (a: QuickNote, b: QuickNote) => {
    if (!energy || a.difficulty !== b.difficulty) return 0;
    if (energy >= 4 && a.difficulty === 'demanding') return remaining(b) - remaining(a);
    if (energy <= 2 && a.difficulty === 'light') {
      return remaining(a) - remaining(b) || Number(b.priority === 'low') - Number(a.priority === 'low');
    }
    return 0;
  };
  // Stable sorting keeps the user's order for equivalent choices. Missing
  // difficulty is neutral and duration never supplies a difficulty rating.
  ready.sort((a, b) => urgency(a) - urgency(b)
    || Number(fits(b)) - Number(fits(a))
    || energyFit(b, energy) - energyFit(a, energy)
    || Number(phaseOf.has(b.id)) - Number(phaseOf.has(a.id))
    || energyOrder(a, b));
  const active = explicit ?? (meeting ? undefined : ready[0]);
  const queue = [...ready, ...later].filter(t => t.id !== active?.id && !phaseOf.get(t.id)?.past);
  const strained = current && current.planned > current.available;
  const move = current && horizon && (strained || (energy && energy <= 2))
    ? current.tasks.flatMap(t => {
      if (t.id === explicit?.id || t.priority === 'urgent' || (!strained && t.difficulty !== 'demanding')
        || horizon.ctx.plan.allocations.find(a => a.taskId === t.id)?.locked) return [];
      const target = recommendPhase(horizon.ctx, date, t, horizon.budget);
      return target && target !== current.id ? [{ task: t, target }] : [];
    })[0] : undefined;
  return { active, queue, earlier, current, date, phaseOf, move };
}
