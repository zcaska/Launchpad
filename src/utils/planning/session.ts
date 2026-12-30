import type { AppData, QuickNote, DaySchedule } from '../../types';
import { tasksDueToday, parsePeriodDeadline } from '../taskPeriod';
import { orderFocusTasks } from '../taskUrgency';
import { deadlineDay } from './phases';
import { parseDeadline } from '../taskDeadline';
import { planningDate } from './phaseClock';
import { sanitizePlanning } from './storage';
import { dateKey, emptyPlan, type Planning } from './types';

export function todayQueue(tasks: QuickNote[], plan: Planning | undefined, now: Date, schedule?: DaySchedule) {
  const day = schedule ? planningDate(now, schedule) : dateKey(now);
  const due = schedule && schedule.endHour > 24 ? tasks.filter(t => {
    const deadline = parseDeadline(t.deadline, now);
    return deadline && deadlineDay(deadline, schedule).day === day;
  }) : tasksDueToday(tasks, now);
  if (!plan) return due;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const placed = plan.allocations
    .filter((a) => a.date === day)
    .sort((a, b) => a.order - b.order)
    .map((a) => byId.get(a.taskId))
    .filter((t): t is QuickNote => !!t && !t.isDone);
  const overdue = tasks.filter((t) => {
    const deadline = parsePeriodDeadline(t.deadline, now);
    return !t.isDone && deadline && dateKey(deadline) < day;
  });
  const ordered = [
    ...placed,
    ...orderFocusTasks([...due, ...overdue], now),
    ...tasks.filter((t) => t.isDone && (t.completedOn === day || due.includes(t))),
  ];
  return [...new Map(ordered.map((t) => [t.id, t])).values()];
}

export function sourceKey(data: AppData, now: Date, protectedIds: string[]) {
  return JSON.stringify([
    planningDate(now, data.settings.daySchedule),
    data.planning?.revision ?? 0,
    data.settings.daySchedule,
    protectedIds,
    data.quickNotes.map((t) => [
      t.id,
      t.isDone,
      t.deadline,
      t.priority,
      t.durationMinutes,
      t.partialMinutes,
      t.pendingProgress,
      t.text,
      // Keep pre-log draft keys identical until a task gains a real entry.
      ...(t.difficulty ? [t.difficulty] : []),
      ...(t.workLog?.length ? [t.workLog] : []),
    ]),
    // Two offline devices can finalize different plans at the same revision.
    // Include the editable fields so a recovered draft must be reviewed again.
    ...(data.planning ? [[
      data.planning.allocations.map(a => [a.taskId, a.date, a.phase, a.order, a.locked]),
      data.planning.blocks?.map(b => [b.id, b.title, b.date, b.start, b.end]),
      Object.entries(data.planning.availability).sort(([a], [b]) => a.localeCompare(b)),
      data.planning.buffer,
      data.planning.dismissed,
    ]] : []),
  ]);
}

export type Draft = { plan: Planning; excluded: string[]; source: string };
export const draftKey = 'levier_planning_draft_v1:local';
/** Scope cloud previews to both server and account, never to credentials. */
export function cloudPlanningDraftKey(projectUrl: string, userId: string): string {
  return 'levier_planning_draft_v1:cloud:' + encodeURIComponent(projectUrl) + ':' + encodeURIComponent(userId);
}

/** Reject any lossy normalization before touching a cloud preview draft. */
function sameDraftValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameDraftValue(v, b[i]));
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = Object.keys(x).filter(k => x[k] !== undefined);
  return keys.length === Object.keys(y).filter(k => y[k] !== undefined).length && keys.every(k => sameDraftValue(x[k], y[k]));
}

/** Cloud drafts share an account key. A cross-tab lock makes compare-and-write atomic. */
export async function updateCloudDraft(key: string, expected: string | null, replacement: string | null): Promise<'saved' | 'conflict' | 'unavailable'> {
  if (typeof navigator === 'undefined' || !navigator.locks) return 'unavailable';
  try {
    return await navigator.locks.request('levier:planning-draft:' + key, () => {
      if (localStorage.getItem(key) !== expected) return 'conflict' as const;
      if (replacement === null) localStorage.removeItem(key);
      else localStorage.setItem(key, replacement);
      return 'saved' as const;
    });
  } catch { return 'unavailable'; }
}

export function readDraft(tasks: QuickNote[], key = draftKey, stored?: string | null): Draft | undefined {
  try {
    const raw = JSON.parse((stored === undefined ? localStorage.getItem(key) : stored) ?? 'null');
    if (typeof raw?.source !== 'string' || !Array.isArray(raw.excluded)) return;
    if (key !== draftKey && (Object.keys(raw).some(k => !['plan', 'excluded', 'source'].includes(k)) || raw.excluded.some((id: unknown) => typeof id !== 'string'))) return;
    const plan = sanitizePlanning(raw.plan, tasks);
    // Do not silently discard allocations whose tasks changed or disappeared.
    // Leave the original device copy intact for recovery.
    if (plan && Array.isArray(raw.plan?.allocations) && plan.allocations.length === raw.plan.allocations.length
      && (key === draftKey || sameDraftValue(plan, raw.plan)))
      return {
        plan,
        source: raw.source,
        excluded: raw.excluded.filter((id: unknown) => typeof id === 'string'),
      };
  } catch {
    /* A corrupt scratch copy must never replace the accepted plan. */
  }
}

export function discardDraft(key = draftKey) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Device storage may be disabled. */
  }
}

export function applyPlan(data: AppData, draft: Draft, now: Date, protectedIds: string[]): AppData {
  if (draft.source !== sourceKey(data, now, protectedIds)) return data;
  const previous = data.planning ?? emptyPlan();
  const next = sanitizePlanning(draft.plan, data.quickNotes);
  if (!next || next.allocations.length !== draft.plan.allocations.length) return data;
  const today = planningDate(now, data.settings.daySchedule);
  if (
    next.allocations.some(
      (a) =>
        a.date < today && !previous.allocations.some((old) => old.taskId === a.taskId && old.date === a.date),
    )
  )
    return data;
  const history = [...previous.history, { at: now.getTime(), allocations: next.allocations }].slice(-30);
  return { ...data, planning: { ...next, revision: previous.revision + 1, history } };
}

/** Count only dates on which an open task was still scheduled when the day ended.
 * Dismissed suggestions, same-day edits and unfinalized experiments are not evidence of delay.
 */
export function carriedDays(plan: Planning, task: QuickNote, today: string) {
  if (task.isDone || task.pendingReflection || task.partialMinutes || task.subtasks?.some(s => s.isDone)) return 0;
  const latestWork = [...(task.pendingProgress ?? []), ...(task.workLog ?? [])]
    .reduce((last, entry) => entry.date > last ? entry.date : last, '');
  const history = [...plan.history].sort((a, b) => a.at - b.at);
  let count = 0;
  for (let i = 0; i < history.length; i++) {
    const snapshot = history[i];
    const date = snapshot.allocations.find(a => a.taskId === task.id)?.date;
    if (!date || date <= latestWork || date >= today || date < dateKey(new Date(snapshot.at))) continue;
    const next = history[i + 1];
    if (!next || dateKey(new Date(next.at)) > date) count++;
  }
  return count;
}

export function reviewRows(data: AppData, date: string) {
  const history = data.planning?.history ?? [];
  const first = history.findIndex((s) => s.allocations.some((a) => a.date === date));
  if (first < 0) return [];
  const rows = new Map<string, string>();
  history.slice(first).forEach((snapshot, index) => {
    for (const a of snapshot.allocations) {
      if (a.date === date && !rows.has(a.taskId)) rows.set(a.taskId, index ? 'Added later' : 'Original plan');
    }
  });
  const tasks = new Map(data.quickNotes.map((t) => [t.id, t]));
  return Array.from(rows).flatMap(([id, origin]) => {
    const task = tasks.get(id);
    if (!task) return [];
    const placement = data.planning?.allocations.find((a) => a.taskId === id);
    const worked =
      task.workLog?.some((p) => p.date === date) ||
      task.pendingProgress?.some((p) => p.date === date) ||
      task.partialMinutes;
    const result = task.isDone
      ? task.completedOn && task.completedOn !== date
        ? 'Completed ' + task.completedOn
        : 'Completed'
      : placement && placement.date !== date
        ? 'Moved to ' + placement.date
        : !placement
          ? 'Removed from plan'
          : worked
            ? 'Partially worked on'
            : 'Unfinished';
    return [{ id, text: task.text, origin, result }];
  });
}
