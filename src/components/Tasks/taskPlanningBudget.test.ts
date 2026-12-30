import assert from 'node:assert/strict';
import type { AppData, QuickNote } from '../../types';
import { emptyPlan, type Context } from '../../utils/planning/types';
import { taskPlanningConflict } from './taskPlanning';
import { moveTask } from '../../utils/planning/board';
import { placementCheck } from '../../utils/planning/conflict';

const today = new Date('2026-12-30T15:00:00');
const task = (id: string, changes: Partial<QuickNote> = {}): QuickNote => ({
  id, text: id, isDone: false, createdAt: 1, durationMinutes: 90, ...changes,
});
const plannedUndated = task('planned', {
  partialMinutes: 15,
  workLog: [{ id: 'work-1', date: '2026-12-30', minutes: 15 }],
});
const context: Context = {
  data: {
    quickNotes: [plannedUndated],
    settings: { daySchedule: { startHour: 9, endHour: 17, workDays: [1, 2, 3, 4, 5] } },
  } as AppData,
  now: today,
  plan: {
    ...emptyPlan(),
    allocations: [{ taskId: 'planned', date: '2026-12-30', order: 0, locked: true }],
  },
  protectedIds: [],
  excluded: [],
};

const over = taskPlanningConflict(
  { text: 'Draft', durationMinutes: 90, deadline: '2026-12-30' }, [plannedUndated], today, undefined, undefined, context,
);
assert.equal(over?.kind, 'over', 'planned undated work and partial progress affect finalized-plan capacity');
assert.equal(over!.required - over!.available, 30);

const fits = taskPlanningConflict(
  { text: 'Draft', durationMinutes: 30, deadline: '2026-12-30' }, [plannedUndated], today, undefined, undefined, context,
);
assert.equal(fits, undefined, 'draft under the remaining target does not warn');

const noSlotContext: Context = {
  ...context,
  data: { ...context.data, quickNotes: [task('planned', { durationMinutes: 60 })] },
};
const noSlot = taskPlanningConflict(
  { text: 'Draft', durationMinutes: 30, deadline: '2026-12-30 15:30' },
  noSlotContext.data.quickNotes, today, undefined, undefined, noSlotContext,
);
assert.equal(noSlot?.kind, 'cutoff', 'a deadline gap conflict on the draft is called out');
assert.equal(noSlot?.deadline?.getMinutes(), 30);

const edit = taskPlanningConflict(
  { text: 'planned', durationMinutes: 90, deadline: '2026-12-30' },
  [plannedUndated], today, undefined, 'planned', context,
);
assert.equal(edit, undefined, 'editing preserves its allocation and subtracts existing partial work once');
const added = taskPlanningConflict({ text: 'planned', durationMinutes: 160 }, [plannedUndated], today, undefined, 'planned', context);
assert.equal(added!.required - added!.available, 10,
  'an undated task still consumes time on its allocated day',
);
const meeting = { id: 'call', title: 'Board call', date: '2026-12-30', start: 960, end: 1005 };
const busy = { ...context, plan: { ...context.plan, blocks: [meeting] } };
const busyResult = taskPlanningConflict({ text: 'Urgent', durationMinutes: 20, deadline: '2026-12-30', priority: 'urgent' },
    [plannedUndated], today, undefined, undefined, busy);
assert.equal(busyResult!.required - busyResult!.available, 5,
  'a fixed call can turn an otherwise feasible request into a real five-minute shortfall',
);

const standalone = taskPlanningConflict(
  { text: 'Draft', durationMinutes: 30, deadline: '2026-12-30' },
  [task('existing', { deadline: '2026-12-30', partialMinutes: 60 })], today, 60,
);
assert.equal(standalone, undefined, 'ordinary progress reduces standalone estimated workload');
assert.deepEqual(
  taskPlanningConflict({ text: 'planned', deadline: '2026-12-30', durationMinutes: 90 },
    [plannedUndated], today, 60, 'planned'),
  undefined,
  'standalone edits retain the progress already recorded on this task',
);
assert.deepEqual(
  taskPlanningConflict({ text: '  ', durationMinutes: 60, deadline: '2026-12-30' }, [], today, 0),
  undefined,
  'untitled drafts do not show planning warnings',
);

const next = task('new');
const proposed: Context = {
  ...context,
  data: { ...context.data, quickNotes: [plannedUndated, next] },
  plan: { ...context.plan, availability: { '2026-12-31': 100 } },
};
const target = '2026-12-30';
const move = moveTask(proposed, next.id, target);
const check = placementCheck(proposed, next, move, target);
assert.equal(check?.conflict.kind, 'over');
assert.equal(check?.alternative, '2027-01-01', 'the next day has only 80 minutes inside its buffer');
assert.equal(proposed.plan.allocations.length, 1, 'previewing the decision never writes a placement');
assert.equal(placementCheck(proposed, next, moveTask(proposed, next.id, '2027-01-01'), '2027-01-01'), undefined);
const timed = { ...next, deadline: '2026-12-30 16:45' };
const timedContext = { ...proposed, data: { ...proposed.data, quickNotes: [plannedUndated, timed] } };
assert.equal(placementCheck(timedContext, timed, move, target)?.alternative, undefined,
  'never suggest moving a task past its deadline');
const rename = taskPlanningConflict(
  { text: 'Rename', durationMinutes: 90, priority: 'medium' }, [plannedUndated], today, undefined, 'planned',
  { ...context, plan: { ...context.plan, availability: { [target]: 0 } } },
);
assert.equal(rename, undefined, 'an unrelated edit does not require confirmation on a full day');
const dayOff = taskPlanningConflict(
  { text: 'Weekend call', durationMinutes: 45, deadline: '2027-01-02' },
  [], today, 120, undefined, { ...context, plan: emptyPlan() },
);
assert.equal(dayOff?.kind, 'over', 'future non-workdays are checked even before the first plan');
assert.equal(dayOff?.available, 0);
const exhausted = task('logged', { workLog: [{id: 'prior', minutes: 90, date: target}] });
const exhaustedCtx = { ...context, data: { ...context.data, quickNotes: [exhausted] } };
assert.equal(placementCheck(exhaustedCtx, exhausted, moveTask(exhaustedCtx, exhausted.id, target), target)
  ?.conflict.kind, 'estimate', 'never propose a zero-minute slot');
const blocked = task('deadline', { durationMinutes: 30, deadline: '2026-12-30 15:45' });
const gapContext = { ...context, plan: emptyPlan(), data: { ...context.data, quickNotes: [blocked] } };
assert.equal(taskPlanningConflict(
  { text: 'Urgent', durationMinutes: 30, deadline: target, priority: 'urgent' },
  [blocked], today, undefined, undefined, gapContext,
)?.kind, 'displaced', 'a new urgent task can displace an earlier timed deadline');
console.log('Task overload decisions, protected deadlines, alternatives and editing passed.');
