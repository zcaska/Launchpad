import type { QuickNote } from '../../types';
import { parseDeadline } from '../taskDeadline';
import { dateKey, type Allocation, type Capacity, type Context, type Proposal } from './types';

import { remaining } from './workload';
export { remaining, loggedMinutes } from './workload';
import { phaseWindows, planningDate, planningMinute } from './phaseClock';
import { phaseCandidates, deadlineDay, dayBlocks } from './phases';

const positive = (value: number | undefined) => (Number.isFinite(value) ? Math.max(0, value!) : 0);

function localDate(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const value = new Date(`${key}T00:00:00`);
  return !Number.isNaN(value.getTime()) && dateKey(value) === key ? value : null;
}

function due(task: QuickNote, ctx: Context): Date | null {
  return parseDeadline(task.deadline, ctx.now);
}

function freeTime(ctx: Context, date: string) {
  const day = localDate(date);
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const schedule = ctx.data.settings.daySchedule;
  const override = ctx.plan.availability[date];
  const windows: Capacity['windows'] = [];
  if (!day || date < today || (!Number.isFinite(override) && !schedule.workDays.includes(day.getDay()))) {
    return { windows, available: 0 };
  }
  const now = Math.floor(planningMinute(ctx.now, schedule));
  let cursor = Math.max(Math.round(schedule.startHour * 60), date === today ? now : 0);
  const end = Math.round(schedule.endHour * 60);
  const blocks = dayBlocks(ctx, date).filter(b => b.start < end && b.end > cursor);

  // The cursor only advances, so nested, adjacent and overlapping events
  // remove each occupied minute exactly once.
  for (const block of blocks) {
    if (block.start > cursor) windows.push({ start: cursor, end: block.start });
    cursor = Math.max(cursor, block.end);
  }
  if (cursor < end) windows.push({ start: cursor, end });
  const minutes = windows.reduce((sum, window) => sum + window.end - window.start, 0);
  // An energy/availability cap limits the total amount of work, not which
  // intervals can be used. The longest usable gap may be late in the day.
  const available = Number.isFinite(override) ? Math.min(minutes, positive(override)) : minutes;
  return { windows, available };
}

function ordered(open: Map<string, QuickNote>, allocations: Allocation[], date: string): QuickNote[] {
  const seen = new Set<string>();
  return allocations
    .filter((item) => item.date === date)
    .sort((a, b) => a.order - b.order || a.taskId.localeCompare(b.taskId))
    .flatMap((item) => {
      const task = open.get(item.taskId);
      if (!task || seen.has(task.id)) return [];
      seen.add(task.id);
      return [task];
    });
}

// Reuse immutable inputs across every trial placement in a suggestion or
// distribution pass. Never retain a cache across clock ticks or draft edits.
function evaluator(ctx: Context) {
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const open = new Map<string, QuickNote>();
  for (const task of ctx.data.quickNotes) {
    if (!task.isDone && !task.pendingReflection) open.set(task.id, task);
  }
  const estimates = new Map<string, number>();
  const deadlines = new Map<string, { day: string; minute: number }>();
  const obligations = new Map<string, QuickNote[]>();
  for (const task of open.values()) {
    estimates.set(task.id, remaining(task));
    const deadline = due(task, ctx);
    if (!deadline) continue;
    const { day, minute } = deadlineDay(deadline, ctx.data.settings.daySchedule);
    deadlines.set(task.id, { day, minute });
    const key = day < today ? today : day;
    const list = obligations.get(key) ?? [];
    list.push(task);
    obligations.set(key, list);
  }
  const days = new Map<string, ReturnType<typeof freeTime>>();
  const rankedDays = new Set<string>();
  function budget(date: string) {
    let value = days.get(date);
    if (!value) {
      value = freeTime(ctx, date);
      days.set(date, value);
    }
    return value;
  }

  const phases = phaseWindows(ctx.data.settings.daySchedule);
  function project(date: string, work: QuickNote[], allocations: Allocation[]) {
    const { windows, available } = budget(date);
    const slots: Capacity['slots'] = [];
    const unscheduledIds: string[] = [];
    const warnings: string[] = [];
    const current = date === today ? planningMinute(ctx.now, ctx.data.settings.daySchedule) : 0;
    const assignments = new Map(allocations.filter(a => a.date === date && a.phase)
      .map(a => [a.taskId, phases.find(p => p.id === a.phase && p.end > current)]));
    // This is only a feasibility check. A missed phase never shifts another
    // phase. Reserve bounded work first and let Anytime use the remaining gaps.
    const gaps = windows.slice();
    let used = 0;
    const limit = (t: QuickNote) => {
      const deadline = deadlines.get(t.id);
      return Math.min(assignments.get(t.id)?.end ?? Infinity,
        deadline?.day === date ? deadline.minute : Infinity);
    };
    const orderedWork = assignments.size ? work.slice().sort((a, b) => limit(a) - limit(b)) : work;
    for (const task of orderedWork) {
      const duration = estimates.get(task.id)!;
      const deadline = deadlines.get(task.id);
      const phase = assignments.get(task.id);
      const startAt = phase?.start ?? 0;
      const cutoff = limit(task);
      if (!positive(task.durationMinutes)) warnings.push(`${task.text}: provisional 30m estimate.`);
      if (!duration) {
        warnings.push(`${task.text}: estimate exhausted; enter a revised remaining estimate.`);
      } else if (deadline && deadline.day < date) {
        warnings.push(`${task.text}: deadline has passed.`);
      } else {
        const index = used + duration <= available
          ? gaps.findIndex(w => Math.max(startAt, w.start) + duration <= Math.min(cutoff, w.end)) : -1;
        if (index >= 0) {
          const gap = gaps[index];
          const start = Math.max(startAt, gap.start);
          const end = start + duration;
          gaps.splice(index, 1, ...[{ start: gap.start, end: start }, { start: end, end: gap.end }]
            .filter(w => w.start < w.end));
          slots.push({ taskId: task.id, start, end });
          used += duration;
          continue;
        }
        warnings.push(
          deadline?.day === date
            ? `${task.text}: insufficient time before deadline (${task.deadline}).`
            : `${task.text}: no uninterrupted ${duration}m slot.`,
        );
      }
      unscheduledIds.push(task.id);
    }
    return { slots: slots.sort((a,b) => a.start - b.start), unscheduledIds, warnings, conflicts: unscheduledIds.length };
  }

  function evaluate(date: string, allocations: Allocation[]): Capacity {
    const { windows, available } = budget(date);
    const selected = ordered(open, allocations, date);
    const selectedIds = new Set(selected.map((task) => task.id));
    const covered = new Map<string, Set<string>>();
    const dueToday = obligations.get(date) ?? [];
    if (dueToday.length > 1 && !rankedDays.has(date)) {
      dueToday.sort((a, b) => rank(a, b, ctx));
      rankedDays.add(date);
    }
    const earlierDates = new Map<string, string>();
    if (date > today && dueToday.length) {
      for (const a of allocations) {
        if (a.date >= today && a.date < date) earlierDates.set(a.taskId, a.date);
      }
    }
    const unplanned = dueToday.filter((task) => {
      if (selectedIds.has(task.id)) return false;
      const earlier = earlierDates.get(task.id);
      if (!earlier) return true;
      // An earlier placement only covers a deadline if the work actually
      // has a usable slot there. Later overload never erases earlier slots.
      if (!covered.has(earlier)) {
        const earlierWork = ordered(open, allocations, earlier);
        const { slots } = project(earlier, earlierWork, allocations);
        covered.set(earlier, new Set(slots.map((slot) => slot.taskId)));
      }
      return !covered.get(earlier)!.has(task.id);
    });
    const planned = selected.reduce((sum, task) => sum + estimates.get(task.id)!, 0);
    const reserved = unplanned.reduce((sum, task) => sum + estimates.get(task.id)!, 0);
    return {
      ...project(date, [...selected, ...unplanned], allocations),
      windows,
      available,
      target: Math.floor((available * (100 - Math.min(100, positive(ctx.plan.buffer)))) / 100),
      planned,
      reserved,
      required: planned + reserved,
      shortfall: Math.max(0, planned + reserved - available),
      dueIds: unplanned.map((t) => t.id),
    };
  }

  function feasible(task: QuickNote, date: string, allocations: Allocation[]) {
    const deadline = deadlines.get(task.id);
    const duration = estimates.get(task.id);
    if (!duration || (deadline && date > deadline.day) || duration > budget(date).available) return false;
    const result = evaluate(date, allocations);
    return result.required <= result.target && !result.conflicts ? result : false;
  }
  return { open, evaluate, feasible };
}

export function capacity(ctx: Context, date: string): Capacity {
  return evaluator(ctx).evaluate(date, ctx.plan.allocations);
}

/** Share the task and deadline index across the whole visible period. */
export function periodCapacity(ctx: Context, dates: string[]) {
  const { evaluate } = evaluator(ctx);
  return dates.map((day) => ({ day, c: evaluate(day, ctx.plan.allocations) }));
}

/** Local, end-exclusive Tasks and Radar ranges use the finalized plan, independent of list filters. */
export function rangeBudget(ctx: Context, range: { start: Date; end: Date }) {
  const { evaluate } = evaluator(ctx);
  let available = 0;
  let required = 0;
  let conflicts = 0;
  const today = localDate(planningDate(ctx.now, ctx.data.settings.daySchedule))!;
  const cursor = new Date(Math.max(+range.start, +today));
  cursor.setHours(12, 0, 0, 0);
  while (cursor < range.end) {
    const day = evaluate(dateKey(cursor), ctx.plan.allocations);
    available += day.available;
    required += day.required;
    conflicts += day.conflicts;
    cursor.setDate(cursor.getDate() + 1);
  }
  return { available, required, conflicts };
}

const priority = (task: QuickNote) => ({ urgent: 0, high: 1, medium: 2, low: 3 })[task.priority ?? 'medium'];
function rank(a: QuickNote, b: QuickNote, ctx: Context): number {
  const ad = due(a, ctx)?.getTime() ?? Infinity;
  const bd = due(b, ctx)?.getTime() ?? Infinity;
  const overdueA = ad < ctx.now.getTime();
  const overdueB = bd < ctx.now.getTime();
  return (
    Number(overdueB) - Number(overdueA) ||
    Number(b.priority === 'urgent') - Number(a.priority === 'urgent') ||
    ad - bd ||
    priority(a) - priority(b) ||
    a.id.localeCompare(b.id)
  );
}

function reason(task: QuickNote, ctx: Context): string {
  const deadline = due(task, ctx);
  if (deadline && deadline < ctx.now) return `Overdue; ${remaining(task)}m left.`;
  if (deadline) return `Due ${task.deadline}; ${remaining(task)}m left.`;
  return `${task.priority ?? 'medium'} priority; ${remaining(task)}m left.`;
}

export function suggest(ctx: Context, date: string, limit = 8) {
  if (!localDate(date) || date < planningDate(ctx.now, ctx.data.settings.daySchedule)) return [];
  const baseline = ctx.plan.allocations;
  const omit = new Set([...baseline.map((a) => a.taskId), ...ctx.excluded, ...ctx.protectedIds]);
  const { open, feasible, evaluate } = evaluator(ctx);
  const candidates = [...open.values()].filter((t) => !omit.has(t.id)).sort((a, b) => rank(a, b, ctx));
  if (!candidates.length || limit <= 0) return [];
  const current = evaluate(date, baseline);
  // Adding an unallocated task can only maintain (already reserved) or increase demand.
  if (current.required > current.target)
    return candidates.slice(0, limit).map(task => ({ task, reason: reason(task, ctx), fits: false }));
  const reserved = new Set(current.dueIds);
  const order = nextOrder(baseline, date);
  const fits: QuickNote[] = [];
  const rest: QuickNote[] = [];
  // Evaluate each task at most once, stopping as soon as the visible list is full.
  for (const task of candidates) {
    const allocation = { taskId: task.id, date, order, locked: false };
    const added = reserved.has(task.id) ? 0 : remaining(task);
    if (added <= current.target - current.required && feasible(task, date, [...baseline, allocation])) fits.push(task);
    else rest.push(task);
    if (fits.length >= limit) break;
  }
  return [...fits, ...rest]
    .slice(0, limit)
    .map((task, index) => ({ task, reason: reason(task, ctx), fits: index < fits.length }));
}

function nextOrder(allocations: Allocation[], date: string): number {
  return Math.max(-1, ...allocations.filter((item) => item.date === date).map((item) => item.order)) + 1;
}

function days(ctx: Context, dates: string[]): string[] {
  return [...new Set(dates)].filter((date) => !!localDate(date) && date >= planningDate(ctx.now, ctx.data.settings.daySchedule)).sort();
}

/** Recheck the whole day, including Anytime and unplaced deadline reservations.
 * A suggestion cannot solve an overload by creating a new one elsewhere.
 */
export function recommendPhase(ctx: Context, date: string, task: QuickNote, budget: Capacity) {
  const existing = ctx.plan.allocations.find(a => a.taskId === task.id);
  const { evaluate } = evaluator(ctx);
  return phaseCandidates(ctx, date, task, budget).find(phase => {
    const allocations = existing
      ? ctx.plan.allocations.map(a => a === existing ? { ...a, date, phase } : a)
      : [...ctx.plan.allocations, { taskId: task.id, date, phase, locked: false, order: nextOrder(ctx.plan.allocations, date) }];
    const after = evaluate(date, allocations);
    return after.slots.some(s => s.taskId === task.id) &&
      after.unscheduledIds.every(id => budget.unscheduledIds.includes(id));
  });
}

/** Build a proposal without mutating the accepted plan or original tasks. */
export function distribute(ctx: Context, dates: string[], ids?: string[]): Proposal {
  const scope = days(ctx, dates);
  const { open, feasible } = evaluator(ctx);
  const selection = ids === undefined ? [...open.keys()] : [...new Set(ids)];
  const chosen = new Set(selection);
  const fixed = (item: Allocation) =>
    ids === undefined ||
    !chosen.has(item.taskId) ||
    item.locked ||
    ctx.protectedIds.includes(item.taskId) ||
    ctx.excluded.includes(item.taskId);
  let allocations = ctx.plan.allocations.map((item) => ({ ...item }));
  const result: Proposal = { allocations, reasons: {}, unplaced: {} };
  const candidates = selection
    .map((id) => open.get(id))
    .filter((task): task is QuickNote => !!task)
    .sort((a, b) => rank(a, b, ctx));
  for (const id of selection) if (!open.has(id)) result.unplaced[id] = 'Task is missing or complete.';
  for (const task of candidates) {
    if (ctx.excluded.includes(task.id)) {
      result.unplaced[task.id] = 'Excluded; placement kept.';
      continue;
    }
    if (allocations.some((item) => item.taskId === task.id && fixed(item))) {
      result.reasons[task.id] = 'Existing placement kept.';
      continue;
    }
    if (ctx.protectedIds.includes(task.id)) {
      result.unplaced[task.id] = 'Protected work needs manual placement.';
      continue;
    }
    allocations = allocations.filter((item) => item.taskId !== task.id);
    let placed = false;
    let lacksPhaseSpace = false;
    const possible: { date: string; allocations: Allocation[]; load: number }[] = [];
    for (const date of scope) {
      const item: Allocation = { taskId: task.id, date, order: nextOrder(allocations, date), locked: false };
      const proposed = [...allocations, item];
      const dayCapacity = feasible(task, date, proposed);
      if (!dayCapacity) continue;
      const draftCtx = { ...ctx, plan: { ...ctx.plan, allocations: proposed } };
      const phase = recommendPhase(draftCtx, date, task, dayCapacity);
      if (!phase) {
        lacksPhaseSpace = true;
        continue;
      }
      const phased = [...allocations, { ...item, phase }];
      if (!feasible(task, date, phased)) continue;
      possible.push({
        date,
        allocations: phased,
        load: dayCapacity.target > 0 ? dayCapacity.required / dayCapacity.target : Infinity,
      });
    }
    if (possible.length) {
      // Deadline and urgent work keep earliest-day behavior. Flexible undated
      // work goes to the day with the most relative capacity left.
      const flexible = !due(task, ctx) && task.priority !== 'urgent';
      const choice = flexible
        ? possible.sort((a, b) => a.load - b.load || a.date.localeCompare(b.date))[0]
        : possible[0];
      allocations = choice.allocations;
      result.reasons[task.id] = `${reason(task, ctx)} Fits ${choice.date}.`;
      placed = true;
    }
    if (!placed) {
      result.unplaced[task.id] =
        remaining(task) === 0
          ? 'Estimate exhausted; revise it before placing.'
          : lacksPhaseSpace
            ? 'No suitable phase found. Choose a phase to plan it yourself.'
          : due(task, ctx)
            ? 'No time before the deadline.'
            : 'No space within the daily target.';
      const original = ctx.plan.allocations.find((item) => item.taskId === task.id);
      if (original) allocations = [...allocations, { ...original }];
    }
  }
  result.allocations = allocations;
  return result;
}

export function relieve(ctx: Context, date: string, targets: string[]): Proposal {
  let allocations = ctx.plan.allocations.map((item) => ({ ...item }));
  const result: Proposal = { allocations, reasons: {}, unplaced: {} };
  const destinations = days(ctx, targets).filter((day) => day > date);
  const { open, evaluate, feasible } = evaluator(ctx);
  let current = evaluate(date, allocations);
  // For a hard overload remove the immediate shortfall first. A second
  // pass can reclaim the buffer without unexpectedly moving additional work.
  const limit = current.shortfall ? current.available : current.target;
  const needsRelief = () => current.required > limit || current.conflicts > 0;
  const failed = new Set(current.unscheduledIds);
  const flexible = ordered(open, allocations, date)
    .filter(
      (task) =>
        task.priority !== 'urgent' &&
        !ctx.protectedIds.includes(task.id) &&
        !ctx.excluded.includes(task.id) &&
        !allocations.find((item) => item.taskId === task.id)?.locked,
    )
    .sort(
      (a, b) =>
        (current.shortfall ? 0 : Number(failed.has(b.id)) - Number(failed.has(a.id))) ||
        priority(b) - priority(a) ||
        rank(b, a, ctx),
    );
  for (const task of flexible) {
    if (!needsRelief()) break;
    let moved = false;
    for (const target of destinations) {
      const proposed = allocations.map((item) =>
        item.taskId === task.id ? { ...item, date: target, order: nextOrder(allocations, target) } : item,
      );
      const destination = feasible(task, target, proposed);
      if (!destination) continue;
      const after = evaluate(date, proposed);
      // Never trade an unresolved deadline for a lighter-looking day, or
      // move unrelated work when only a gap conflict needs resolving.
      if (
        after.required >= current.required ||
        after.conflicts > current.conflicts ||
        (current.required <= limit && after.conflicts === current.conflicts)
      )
        continue;
      allocations = proposed;
      result.reasons[task.id] =
        `Moving to ${target} frees ${current.required - after.required}m and leaves ${destination.available - destination.required}m there.`;
      current = after;
      moved = true;
      break;
    }
    if (!moved) result.unplaced[task.id] = 'No suitable later slot. Kept in place.';
  }
  if (needsRelief()) result.unplaced['capacity'] = 'Check fixed work, deadlines or available time.';
  result.allocations = allocations;
  return result;
}
