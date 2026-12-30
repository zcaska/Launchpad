import type { QuickNote } from '../../types';
import { phases, type Phase, type Allocation, type FixedBlock, type Planning } from './types';
import { isValidLocalDate, parseLocalDate } from '../taskPeriod';

export class UnsupportedPlanningVersionError extends Error {
  constructor() {
    super('This plan was saved by a newer version. Update Levier before opening or restoring it.');
  }
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const date = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = parseLocalDate(value);
  return !!parts && isValidLocalDate(parts.year, parts.month, parts.day);
};

// Commitments survive task cleanup. Overlaps are meaningful and must remain visible.
function fixedBlocks(items: unknown[]): FixedBlock[] {
  const seen = new Set<string>();
  const blocks: FixedBlock[] = [];
  for (const item of items) {
    if (!record(item)) continue;
    const { id, title, date: day, start, end } = item;
    if (
      typeof id !== 'string' ||
      !id.trim() ||
      seen.has(id) ||
      typeof title !== 'string' ||
      !title.trim() ||
      !date(day) ||
      typeof start !== 'number' ||
      !Number.isInteger(start) ||
      start < 0 ||
      typeof end !== 'number' ||
      !Number.isInteger(end) ||
      end > 1440 ||
      start >= end
    )
      continue;
    seen.add(id);
    blocks.push({ id, title: title.trim(), date: day, start, end });
  }
  return blocks;
}

/** Unknown schemas must fail before any backup or primary can be rewritten. */
export function sanitizePlanning(value: unknown, tasks: QuickNote[]): Planning | undefined {
  if (value == null) return undefined;
  if (!record(value)) return undefined;
  if (value.version !== 1) throw new UnsupportedPlanningVersionError();
  const existing = new Set(tasks.map((task) => task.id));
  const active = new Set(tasks.filter((task) => !task.isDone).map((task) => task.id));
  const allocations = (items: unknown, ids: Set<string>): Allocation[] => {
    const seen = new Set<string>();
    return (Array.isArray(items) ? items : []).flatMap((item) => {
      if (
        !record(item) ||
        typeof item.taskId !== 'string' ||
        !ids.has(item.taskId) ||
        seen.has(item.taskId) ||
        !date(item.date)
      )
        return [];
      seen.add(item.taskId);
      return [
        {
          taskId: item.taskId,
          date: item.date,
          order: Number.isSafeInteger(item.order) && (item.order as number) >= 0 ? (item.order as number) : 0,
          locked: item.locked === true,
          ...(phases.includes(item.phase as Phase) ? { phase: item.phase as Phase } : {}),
        },
      ];
    });
  };
  const availability = Object.fromEntries(
    Object.entries(record(value.availability) ? value.availability : {}).filter(
      ([key, minutes]) =>
        date(key) && Number.isSafeInteger(minutes) && (minutes as number) >= 0 && (minutes as number) <= 1440,
    ),
  ) as Record<string, number>;
  return {
    version: 1,
    revision:
      Number.isSafeInteger(value.revision) && (value.revision as number) >= 0
        ? (value.revision as number)
        : 0,
    allocations: allocations(value.allocations, active),
    availability,
    buffer:
      Number.isInteger(value.buffer) && (value.buffer as number) >= 0 && (value.buffer as number) <= 100
        ? (value.buffer as number)
        : 20,
    history: (Array.isArray(value.history) ? value.history : [])
      .filter(
        (item) => record(item) && typeof item.at === 'number' && Number.isFinite(item.at) && item.at >= 0,
      )
      .slice(-30)
      .map((item) => ({ at: item.at as number, allocations: allocations(item.allocations, existing) })),
    dismissed: [
      ...new Set(
        (Array.isArray(value.dismissed) ? value.dismissed : []).filter(
          (item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 512,
        ),
      ),
    ].slice(-500),
    ...(Array.isArray(value.blocks) ? { blocks: fixedBlocks(value.blocks) } : {}),
  };
}

/** Completion/deletion removes active placements; history never recreates them. */
export function cleanPlanning(plan: Planning, tasks: QuickNote[]): Planning {
  const cleaned = sanitizePlanning(plan, tasks)!;
  if (JSON.stringify(cleaned) === JSON.stringify(plan)) return plan;
  return { ...cleaned, revision: cleaned.revision + 1 };
}
