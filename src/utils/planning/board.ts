import { planningDate } from './phaseClock';
import { parseDeadline } from '../taskDeadline';
import { capacity } from './rules';
import { type Allocation, type Context, type Planning, type FixedBlock } from './types';

export function dayWork(plan: Planning, date: string) {
  return plan.allocations.filter((a) => a.date === date).sort((a, b) => a.order - b.order);
}

/** A drop and its preview use the same immutable operation. Null returns work to the backlog. */
export function moveTask(ctx: Context, taskId: string, target: string | null, before?: string): Planning {
  const { plan } = ctx;
  const old = plan.allocations.find((a) => a.taskId === taskId);
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  if (old?.locked || (target && target < today) || (before === taskId && old?.date === target)) return plan;
  if (!ctx.data.quickNotes.some((t) => t.id === taskId && !t.isDone && !t.pendingReflection)) return plan;
  const rest = plan.allocations.filter((a) => a.taskId !== taskId);
  if (!target) return old ? { ...plan, allocations: rest } : plan;
  const ordered = dayWork(plan, target).filter((a) => a.taskId !== taskId);
  const index = ordered.findIndex((a) => a.taskId === before);
  ordered.splice(index < 0 ? ordered.length : index, 0, { taskId, date: target, locked: false, order: 0, ...(old?.phase && { phase: old.phase }) });
  const allocations: Allocation[] = [
    ...rest.filter((a) => a.date !== target),
    ...ordered.map((a, order) => ({ ...a, order })),
  ];
  const dismissed =
    old && old.date < today ? [...new Set([...plan.dismissed, taskId + '@' + old.date])] : plan.dismissed;
  return { ...plan, allocations, dismissed };
}

export function changedBlocks(plan: Planning, accepted: Planning) {
  const next = new Map(plan.blocks?.map((b) => [b.id, b]));
  const old = new Map(accepted.blocks?.map((b) => [b.id, b]));
  const changes: { before?: FixedBlock; after?: FixedBlock }[] = [];
  for (const id of new Set([...next.keys(), ...old.keys()])) {
    const before = old.get(id),
      after = next.get(id);
    if (
      !before ||
      !after ||
      before.title !== after.title ||
      before.date !== after.date ||
      before.start !== after.start ||
      before.end !== after.end
    )
      changes.push({ before, after });
  }
  return changes;
}

export function conflictsOn(plan: Planning, date: string) {
  const blocks = plan.blocks?.filter((b) => b.date === date).sort((a, b) => a.start - b.start) ?? [];
  return blocks.some((b, i) => i > 0 && b.start < blocks[i - 1].end);
}

/** Include dates whose reserved due work changes even if their allocations don't. */
export function reviewDays(ctx: Context, accepted: Planning) {
  const { plan } = ctx;
  const dates = new Set<string>();
  const moved = new Set<string>();
  const previous = new Map(accepted.allocations.map((a) => [a.taskId, a]));
  for (const a of plan.allocations) {
    const old = previous.get(a.taskId);
    if (!old || a.date !== old.date || a.order !== old.order || a.locked !== old.locked || a.phase !== old.phase) {
      dates.add(a.date);
      if (old) dates.add(old.date);
      moved.add(a.taskId);
    }
    previous.delete(a.taskId);
  }
  for (const a of previous.values()) {
    dates.add(a.date);
    moved.add(a.taskId);
  }
  for (const d of [...Object.keys(accepted.availability), ...Object.keys(plan.availability)]) {
    if (accepted.availability[d] !== plan.availability[d]) dates.add(d);
  }
  for (const { before, after } of changedBlocks(plan, accepted)) {
    if (before) dates.add(before.date);
    if (after) dates.add(after.date);
  }
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const affected = new Set(plan.allocations.filter((a) => dates.has(a.date)).map((a) => a.taskId));
  if (plan.buffer !== accepted.buffer)
    for (const a of plan.allocations) if (a.date >= today) dates.add(a.date);
  for (const t of ctx.data.quickNotes) {
    if (!moved.has(t.id) && !affected.has(t.id) && plan.buffer === accepted.buffer) continue;
    if (t.isDone || t.pendingReflection) continue;
    const cutoff = parseDeadline(t.deadline, ctx.now);
    if (!cutoff) continue;
    const day = planningDate(cutoff, ctx.data.settings.daySchedule);
    const key = day < today ? today : day;
    if (!dates.has(key)) {
      const c = capacity(ctx, key);
      const prior = capacity({ ...ctx, plan: accepted }, key);
      if (
        c.reserved !== prior.reserved ||
        c.conflicts !== prior.conflicts ||
        (c.required > c.target && plan.buffer !== accepted.buffer)
      )
        dates.add(key);
    }
  }
  return [...dates].sort().map((day) => {
    const c = capacity(ctx, day);
    const overlap = conflictsOn(plan, day);
    return {
      day,
      c,
      overlap,
      risk:
        day >= today && (overlap || c.required > c.target || c.conflicts > 0 || c.unscheduledIds.length > 0),
    };
  });
}
