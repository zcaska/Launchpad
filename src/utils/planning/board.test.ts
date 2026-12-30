import assert from 'node:assert/strict';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import { applyPlan, sourceKey, todayQueue } from './session';
import { capacity, distribute, periodCapacity } from './rules';
import { periodDates, shiftPeriod } from './period';
import { emptyPlan, type Context } from './types';
import { changedBlocks, dayWork, moveTask, reviewDays } from './board';

assert.equal(shiftPeriod('2026-12-31', 'day', 1), '2027-01-01');
assert.equal(shiftPeriod('2027-01-04', 'week', -1), '2026-12-29');
const wednesday = '2026-12-30';
const rolling = periodDates(wednesday, 'week');
assert.deepEqual(rolling, [
  '2026-12-30',
  '2026-12-31',
  '2027-01-01',
  '2027-01-02',
  '2027-01-03',
  '2027-01-04',
]);
for (const date of rolling) {
  assert.deepEqual(periodDates(date, 'week', wednesday), rolling);
  assert.equal(periodDates(shiftPeriod(date, 'week', 1), 'week', wednesday)[0], '2027-01-05');
}
assert.equal(periodDates('2027-01-03', 'week')[5], '2027-01-08');
assert.equal(periodDates('2027-01-04', 'week', '2026-12-31')[0], '2026-12-31');
assert.equal(periodDates('2026-12-29', 'week', wednesday)[5], '2026-12-29');
assert.equal(periodDates('2027-03-15', 'week', '2027-03-09')[0], '2027-03-15');
const leapMonth = periodDates('2028-02-15', 'month');
assert.equal(leapMonth.length, 29);
assert.equal(leapMonth[0], '2028-02-01');
assert.equal(leapMonth[28], '2028-02-29');
const february = shiftPeriod('2027-01-31', 'month', 1);
assert.equal(february, '2027-02-28');
assert.equal(shiftPeriod(february, 'month', 1, 31), '2027-03-31');

const now = new Date(2027, 0, 4, 9);
const mon = '2027-01-04',
  tue = '2027-01-05';
const notes = Array.from({ length: 6 }, (_, i) => ({
  id: String(i),
  text: 'Work ' + i,
  createdAt: 1,
  isDone: false,
  durationMinutes: 60,
}));
const base: Context = {
  now,
  plan: emptyPlan(),
  protectedIds: [],
  excluded: [],
  data: {
    ...DEFAULT_SEED_DATA,
    quickNotes: notes,
    settings: {
      ...DEFAULT_SEED_DATA.settings,
      daySchedule: { workDays: [1, 2, 3, 4, 5], startHour: 9, endHour: 17 },
    },
  },
};
// A Wednesday board can use next week's working days even across the year boundary.
const midweek = {
  ...base,
  now: new Date(2026, 11, 30, 15),
  plan: { ...base.plan, availability: { '2026-12-30': 0, '2026-12-31': 0, '2027-01-01': 0 } },
};
assert.deepEqual(new Set(distribute(midweek, rolling).allocations.map(a => a.date)), new Set([mon]));

// Only one task fits on the final working afternoon. Neither past dates nor February are eligible.
const lateJanuary = { ...base, now: new Date(2027, 0, 29, 15) };
const proposal = distribute(lateJanuary, periodDates('2027-01-29', 'month'));
assert.deepEqual(
  proposal.allocations.map((a) => a.date),
  ['2027-01-29'],
);
assert.equal(Object.keys(proposal.unplaced).length, notes.length - 1);

let ctx = base;
for (const t of notes) ctx = { ...ctx, plan: moveTask(ctx, t.id, mon) };
assert.equal(base.plan.allocations.length, 0);
assert.equal(todayQueue(notes, base.plan, now).length, 0);
assert.equal(reviewDays(ctx, base.plan)[0].risk, false);
const source = sourceKey(ctx.data, now, []);
const finalized = applyPlan(ctx.data, { plan: ctx.plan, source, excluded: [] }, now, []);
assert.deepEqual(todayQueue(notes, finalized.planning, now), notes);
const ordered = moveTask(ctx, '5', mon, '1');
assert.deepEqual(
  dayWork(ordered, mon).map((a) => a.taskId),
  ['0', '5', '1', '2', '3', '4'],
);
const moved = moveTask(ctx, '0', tue);
assert.equal(capacity({ ...ctx, plan: moved }, mon).required, 300);
assert.equal(capacity({ ...ctx, plan: moved }, tue).required, 60);
assert.equal(ctx.plan.allocations.length, 6);
assert.equal(moveTask(ctx, '0', null).allocations.length, 5);
assert.equal(moveTask(ctx, '0', '2027-01-03'), ctx.plan);
const locked = { ...ctx.plan, allocations: ctx.plan.allocations.map((a) => ({ ...a, locked: true })) };
assert.equal(moveTask({ ...ctx, plan: locked }, '0', tue), locked);
assert.equal(moveTask({ ...ctx, plan: locked }, '0', null), locked);
const interview = { id: 'fixed', title: 'Interview', date: mon, start: 900, end: 960 };
const busy = { ...ctx.plan, blocks: [interview] };
const [warning] = reviewDays({ ...ctx, plan: busy }, ctx.plan);
assert.equal(warning.risk, true);
assert.equal(warning.c.shortfall, 0);
assert.equal(warning.c.target, 336);
assert.equal(warning.c.available, 420);
const draft = { ...ctx, plan: busy };
for (const view of ['day', 'week', 'month'] as const) {
  const days = periodDates(mon, view);
  assert.deepEqual(
    periodCapacity(draft, days),
    days.map((day) => ({ day, c: capacity(draft, day) })),
  );
}
const overlap = { ...busy, blocks: [interview, { ...interview, id: 'two', start: 930, end: 990 }] };
assert.equal(reviewDays({ ...ctx, plan: overlap }, busy)[0].overlap, true);
assert.equal(changedBlocks({ ...busy, blocks: [] }, busy)[0].before, interview);
assert.deepEqual(
  reviewDays({ ...ctx, plan: { ...busy, blocks: [{ ...interview, date: tue }] } }, busy).map((r) => r.day),
  [mon, tue],
);
const saved = applyPlan(ctx.data, { plan: busy, source, excluded: [] }, now, []);
assert.deepEqual(saved.planning?.blocks, [interview]);
assert.equal(saved.quickNotes, notes);
console.log('Day, week and month navigation, draft, finalization, drag, locks and capacity review passed.');
