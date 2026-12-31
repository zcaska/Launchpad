// Run with npx tsx tests/reviews/executiveScale.ts. Local time, synthetic inputs, no persistence.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { DEFAULT_SEED_DATA } from '../../src/data/seedData';
import type { QuickNote } from '../../src/types';
import { periodDates, local } from '../../src/utils/planning/period';
import { capacity, distribute, periodCapacity, relieve } from '../../src/utils/planning/rules';
import { emptyPlan, type Context, type FixedBlock } from '../../src/utils/planning/types';

const monday = '2027-02-01';
const month = periodDates(monday, 'month');
const work = month.filter((d) => [1, 2, 3, 4, 5].includes(local(d).getDay()));
const meeting = (start: number, end: number, date = monday): FixedBlock => ({
  start,
  end,
  date,
  id: date + '-' + start,
  title: 'Board ' + start,
});
const task = (id: string, durationMinutes: number, extra: Partial<QuickNote> = {}): QuickNote => ({
  id,
  text: id,
  createdAt: 1,
  isDone: false,
  durationMinutes,
  ...extra,
});
function setup(quickNotes: QuickNote[], blocks: FixedBlock[] = []): Context {
  return {
    now: new Date(monday + 'T09:00:00'),
    plan: { ...emptyPlan(), blocks, buffer: 20 },
    protectedIds: [],
    excluded: [],
    data: {
      ...DEFAULT_SEED_DATA,
      quickNotes,
      settings: {
        ...DEFAULT_SEED_DATA.settings,
        daySchedule: { startHour: 9, endHour: 17, workDays: [1, 2, 3, 4, 5] },
      },
    },
  };
}

function check(id: number, fn: () => string) {
  try {
    console.log(id, 'PASS', fn());
  } catch (err) {
    console.error(id, 'FAIL', err);
    process.exitCode = 1;
  }
}

check(17, () => {
  const c = capacity(setup([], [meeting(600, 690), meeting(630, 660), meeting(675, 720)]), monday);
  assert.deepEqual(c.windows, [
    { start: 540, end: 600 },
    { start: 720, end: 1020 },
  ]);
  assert.equal(c.available, 360);
  return 'Three meetings total 165m, union 120m. 360m available.';
});
check(18, () => {
  const ctx = setup([task('Merger review', 120)], [meeting(630, 660), meeting(750, 780), meeting(870, 930)]);
  const c = capacity(ctx, monday);
  assert.equal(c.available, 360);
  assert.equal(Math.max(...c.windows.map((w) => w.end - w.start)), 90);
  assert.equal(distribute(ctx, [monday]).allocations.length, 0);
  ctx.plan.allocations = [{ taskId: 'Merger review', date: monday, order: 0, locked: false }];
  assert.deepEqual(capacity(ctx, monday).unscheduledIds, ['Merger review']);
  return '4 x 90m openings. Auto-plan declined 120m, manual plan flagged unslotted.';
});
check(19, () => {
  const ctx = setup([task('Fund transfer', 60, { deadline: monday + 'T10:30' })], [meeting(570, 690)]);
  const c = capacity(ctx, monday);
  assert.deepEqual(c.unscheduledIds, ['Fund transfer']);
  assert.equal(c.reserved, 60);
  const p = distribute(ctx, work);
  assert.equal(p.allocations.length, 0);
  return c.warnings.join(' ') + ' ' + p.unplaced['Fund transfer'];
});
check(20, () => {
  const ctx = setup([task('Legal', 90), task('Crisis', 90, { priority: 'urgent' }), task('Memo', 60)]);
  ctx.plan.availability[monday] = 180;
  ctx.plan.allocations = ctx.data.quickNotes.map(({ id }, order) => ({
    taskId: id,
    date: monday,
    order,
    locked: id === 'Legal',
  }));
  const p = relieve(ctx, monday, work.slice(1));
  assert.deepEqual(p.allocations.slice(0, 2), ctx.plan.allocations.slice(0, 2));
  assert.equal(p.allocations[2].date, work[1]);
  const c = capacity({ ...ctx, plan: { ...ctx.plan, allocations: p.allocations } }, monday);
  assert.equal(c.shortfall, 0);
  return (
    'Locked Legal and urgent Crisis stayed. Memo moved to Tuesday. Monday ' +
    c.required +
    'm vs ' +
    c.target +
    'm target.'
  );
});
check(21, () => {
  const ctx = setup(Array.from({ length: 100 }, (_, i) => task(String(i), 60)));
  const p = distribute(ctx, month.slice(0, 7));
  const days = periodCapacity(
    { ...ctx, plan: { ...ctx.plan, allocations: p.allocations } },
    month.slice(0, 7),
  );
  assert.deepEqual(
    days.map(({ c }) => c.required),
    [360, 360, 360, 360, 360, 0, 0],
  );
  assert.equal(Object.keys(p.unplaced).length, 70);
  return '30 of 100 hours placed. 360m per weekday against 384m target. Weekend empty.';
});

const meetings = work.flatMap((d) => [meeting(600, 630, d), meeting(720, 780, d), meeting(900, 930, d)]);
assert.equal(meetings.length, 60);
const inbox = (size: number) =>
  Array.from({ length: size }, (_, i) =>
    task(['North', 'East', 'South'][i % 3] + i, [15, 30, 45, 60][i % 4], {
      priority: i % 13 === 0 ? 'urgent' : 'medium',
      deadline: i % 5 === 0 ? work[Math.floor(i / 5) % work.length] + 'T16:00' : undefined,
    }),
  );

// Measure only the planning engine. First run reported separately, then warm median and p95.
function measure<T>(run: () => T, count: number) {
  const times: number[] = [];
  function sample() {
    const start = performance.now();
    const value = run();
    times.push(performance.now() - start);
    return value;
  }
  const value = sample();
  const first = times.shift()!;
  for (let i = 0; i < count; i++) sample();
  times.sort((a, b) => a - b);
  const stats = [first, times[Math.floor(count / 2)], times[Math.ceil(0.95 * count) - 1]].map((x) =>
    x.toFixed(2),
  );
  return { value, timing: 'First / warm median / p95 ms (' + count + ' warm runs): ' + stats.join(' / ') };
}

check(22, () => {
  const ctx = setup(inbox(250), meetings);
  const { value: p, timing } = measure(() => distribute(ctx, month), 21);
  const days = periodCapacity({ ...ctx, plan: { ...ctx.plan, allocations: p.allocations } }, month);
  const ids = [...p.allocations.map((a) => a.taskId), ...Object.keys(p.unplaced)];
  assert.equal(ids.length, 250);
  assert.equal(new Set(ids).size, 250);
  assert.ok(days.every(({ c }) => c.required <= c.target && !c.conflicts));
  assert.ok(
    days.every(({ day, c }) =>
      c.slots.every((s) => !meetings.some((b) => b.date === day && b.start < s.end && s.start < b.end)),
    ),
  );
  return p.allocations.length + ' placed, ' + Object.keys(p.unplaced).length + ' left out. ' + timing;
});
check(23, () => {
  const ctx = setup(inbox(1000), meetings);
  ctx.plan.allocations = ctx.data.quickNotes.map(({ id }, i) => ({
    date: work[i % work.length],
    taskId: id,
    order: i,
    locked: false,
  }));
  const { value: days, timing } = measure(() => periodCapacity(ctx, month), 51);
  assert.equal(days.length, 28);
  assert.equal(
    days.reduce((n, { c }) => n + c.planned, 0),
    37500,
  );
  assert.ok(days.every(({ day, c }) => (work.includes(day) ? c.shortfall > 0 : c.required === 0)));
  return 'All 37,500m accounted for. All 20 weekdays overloaded. ' + timing;
});
