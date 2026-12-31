import assert from 'node:assert/strict';
import type { AppData, QuickNote } from '../../types';
import { capacity, distribute, relieve, remaining, suggest } from './rules';
import { emptyPlan, type Allocation, type Context } from './types';

const task = (id: string, changes: Partial<QuickNote> = {}): QuickNote => ({
  id,
  text: id,
  isDone: false,
  createdAt: 1,
  durationMinutes: 60,
  priority: 'medium',
  ...changes,
});
const placement = (taskId: string, date = '2026-12-30', order = 0, locked = false): Allocation => ({
  taskId,
  date,
  order,
  locked,
});
function context(notes: QuickNote[], allocations: Allocation[] = []): Context {
  return {
    data: {
      quickNotes: notes,
      settings: { daySchedule: { startHour: 9, endHour: 17, workDays: [1, 2, 3, 4, 5] } },
    } as AppData,
    now: new Date('2026-12-30T15:00:00'),
    plan: { ...emptyPlan(), allocations },
    protectedIds: [],
    excluded: [],
  };
}

// A: physical limit and comfortable target remain separate; urgent work comes first.
const four = [
  task('proposal', { priority: 'urgent', deadline: '2026-12-30T16:00' }),
  task('assignment', { priority: 'high', deadline: '2026-12-31' }),
  task('research'),
  task('documents', { priority: 'low' }),
];
const a = context(
  four,
  four.map((item, index) => placement(item.id, '2026-12-30', index)),
);
assert.deepEqual(
  [
    capacity(a, '2026-12-30').planned,
    capacity(a, '2026-12-30').available,
    capacity(a, '2026-12-30').shortfall,
    capacity(a, '2026-12-30').target,
  ],
  [240, 120, 120, 96],
);
assert.equal(suggest(context(four), '2026-12-30')[0].task.id, 'proposal');

// An unplaced deadline already counts towards demand. Suggesting it at capacity
// must not count its estimate twice; increasing that estimate blocks all fits.
for (const duration of [120, 121]) {
  const day = '2026-12-30';
  const ctx = context([task('reserved', { deadline: day, durationMinutes: duration }), task('extra')]);
  ctx.plan.buffer = 0;
  assert.deepEqual(suggest(ctx, day).map(({ task, fits }) => [task.id, fits]),
    [['reserved', duration === 120], ['extra', false]]);
}
assert.equal(
  distribute(
    context(four),
    ['2026-12-30'],
    four.map((item) => item.id),
  ).allocations[0].taskId,
  'proposal',
);

// Automatic suggestions put feasible work first and omit protected/review work.
const fitOrder = context([
  task('urgent-too-large', { priority: 'urgent', durationMinutes: 180 }),
  task('small-fit', { priority: 'low', durationMinutes: 30 }),
  task('review', { pendingReflection: true }),
  task('protected'),
]);
fitOrder.protectedIds = ['protected'];
assert.deepEqual(
  suggest(fitOrder, '2026-12-30', 1).map(({ task, fits }) => [task.id, fits]),
  [['small-fit', true]],
);
assert.deepEqual(
  distribute(fitOrder, ['2026-12-30']).allocations.map((a) => a.taskId),
  ['small-fit'],
);
assert.deepEqual(
  suggest(fitOrder, '2026-12-30').map(({ task: item }) => item.id),
  ['small-fit', 'urgent-too-large'],
);

// B: reserve tomorrow's work, offer a feasible subset, and never mutate either day.
const b = context(
  [...four, task('existing', { durationMinutes: 120 })],
  [...a.plan.allocations, placement('existing', '2026-12-31')],
);
b.plan.availability['2026-12-31'] = 180;
b.plan.buffer = 0;
const original = JSON.stringify(b);
const relief = relieve(b, '2026-12-30', ['2026-12-31']);
assert.equal(relief.allocations.filter((item) => item.date === '2026-12-31').length, 2);
assert.equal(relief.allocations.find((item) => item.taskId === 'documents')?.date, '2026-12-31');
assert.equal(
  capacity({ ...b, plan: { ...b.plan, allocations: relief.allocations } }, '2026-12-31').required,
  180,
);
assert.equal(JSON.stringify(b), original);
const example = context(four, a.plan.allocations);
example.plan.availability['2026-12-31'] = 180;
const exampleRelief = relieve(example, '2026-12-30', ['2026-12-31']);
assert.equal(exampleRelief.allocations.find((item) => item.taskId === 'assignment')?.date, '2026-12-30');
assert.equal(exampleRelief.allocations.find((item) => item.taskId === 'proposal')?.date, '2026-12-30');
assert.equal(
  capacity({ ...example, plan: { ...example.plan, allocations: exampleRelief.allocations } }, '2026-12-31')
    .required,
  120,
);
assert.equal(
  capacity({ ...example, plan: { ...example.plan, allocations: exampleRelief.allocations } }, '2026-12-30')
    .shortfall,
  0,
);
// At 20% buffer no extra 60m fits alongside 120m; zero buffer explicitly allows it.
assert.equal(
  relieve({ ...b, plan: { ...b.plan, buffer: 20 } }, '2026-12-30', ['2026-12-31']).allocations.find(
    (item) => item.taskId === 'documents',
  )?.date,
  '2026-12-30',
);

// C: elapsed days and off days are never assigned; today has only afternoon left.
const c = context([task('big', { durationMinutes: 180 }), task('small')]);
const dates = [
  '2026-12-28',
  '2026-12-29',
  '2026-12-30',
  '2026-12-31',
  '2027-01-01',
  '2027-01-02',
  '2027-01-03',
];
const distributed = distribute(c, dates);
assert.equal(distributed.allocations.find((item) => item.taskId === 'big'), undefined);
assert.match(distributed.unplaced.big, /Choose a phase/);
assert.ok(distributed.allocations.find((item) => item.taskId === 'small')?.phase);
assert.equal(capacity(c, '2027-01-02').available, 0);
c.plan.availability['2027-01-02'] = 90;
assert.equal(capacity(c, '2027-01-02').available, 90);
assert.equal(capacity(c, '2026-12-29').available, 0);
assert.deepEqual(distribute(c, dates), distribute(c, dates));

// Flexible undated work spreads according to each day's comfortable capacity.
const balanced = context([
  task('one', { durationMinutes: 60 }),
  task('two', { durationMinutes: 60 }),
  task('three', { durationMinutes: 60 }),
]);
const balancedResult = distribute(balanced, ['2026-12-30', '2026-12-31', '2027-01-01']);
assert.deepEqual(
  Object.fromEntries(
    ['2026-12-30', '2026-12-31', '2027-01-01'].map((date) => [
      date,
      balancedResult.allocations.filter((item) => item.date === date).length,
    ]),
  ),
  { '2026-12-30': 0, '2026-12-31': 2, '2027-01-01': 1 },
);

// D: selected-only distribution preserves unrelated work, locks and exclusions.
const d = context(
  [task('lock'), task('excluded'), task('chosen'), task('unrelated'), task('active')],
  [
    placement('lock', '2026-12-31', 0, true),
    placement('excluded'),
    placement('unrelated'),
    placement('active'),
  ],
);
d.excluded = ['excluded'];
d.protectedIds = ['active'];
const selected = distribute(d, ['2027-01-01'], ['lock', 'excluded', 'chosen', 'active']);
for (const id of ['lock', 'excluded', 'unrelated', 'active']) {
  assert.deepEqual(
    selected.allocations.find((item) => item.taskId === id),
    d.plan.allocations.find((item) => item.taskId === id),
  );
}
assert.equal(selected.allocations.find((item) => item.taskId === 'chosen')?.date, '2027-01-01');
assert.ok(selected.unplaced.excluded);
assert.deepEqual(
  distribute(d, ['2027-01-01']).allocations.filter((item) => item.taskId !== 'chosen'),
  d.plan.allocations,
);
const impossible = context(
  [task('keep', { durationMinutes: 180 }), task('new')],
  [placement('keep', '2026-12-31')],
);
const failed = distribute(impossible, ['2026-12-30'], ['keep', 'new']);
assert.deepEqual(
  failed.allocations.find((item) => item.taskId === 'keep'),
  impossible.plan.allocations[0],
);
assert.ok(failed.unplaced.keep);
const urgentOnly = context(
  [task('urgent', { durationMinutes: 180, priority: 'urgent' })],
  [placement('urgent')],
);
assert.deepEqual(relieve(urgentOnly, '2026-12-30', ['2026-12-31']).allocations, urgentOnly.plan.allocations);
assert.ok(relieve(urgentOnly, '2026-12-30', ['2026-12-31']).unplaced.capacity);

// F: removing due work from selected allocations does not erase its reservation.
const f = context([task('due', { deadline: '2026-12-30' }), task('other')], [placement('other')]);
assert.deepEqual(
  [capacity(f, '2026-12-30').planned, capacity(f, '2026-12-30').reserved, capacity(f, '2026-12-30').required],
  [60, 60, 120],
);
f.plan.allocations.push(placement('due', '2026-12-30', 1), placement('due', '2026-12-30', 2));
assert.equal(capacity(f, '2026-12-30').required, 120);
assert.equal(capacity(f, '2026-12-30').reserved, 0);
const earlier = context([task('dueLater', { deadline: '2026-12-31' })], [placement('dueLater')]);
assert.equal(capacity(earlier, '2026-12-31').required, 0);
earlier.plan.availability['2026-12-30'] = 30;
assert.equal(capacity(earlier, '2026-12-31').reserved, 60);

// Confirmed partial work and pending review entries count once; no timer inference.
const progress = task('partial', {
  durationMinutes: 120,
  partialMinutes: 30,
  timeSpentSeconds: 7200,
  pendingProgress: [
    { id: 'one', date: '2026-12-30', minutes: 15 },
    { id: 'one', date: '2026-12-30', minutes: 15 },
  ],
});
assert.equal(remaining(progress), 75);
assert.equal(remaining(task('default', { durationMinutes: undefined })), 30);
assert.equal(remaining(task('done', { isDone: true, pendingReflection: true })), 0);
const exhausted = context([task('empty', { partialMinutes: 80 })], [placement('empty')]);
assert.ok(capacity(exhausted, '2026-12-30').warnings.some((item) => item.includes('estimate exhausted')));
assert.ok(distribute(context(exhausted.data.quickNotes), ['2026-12-30']).unplaced.empty);

// Timed deadline conflicts remain explicit even with enough whole-day space.
const timed = context([task('cutoff', { durationMinutes: 90, deadline: '16:00' })]);
assert.ok(distribute(timed, ['2026-12-30']).unplaced.cutoff);
timed.plan.allocations.push(placement('cutoff'));
assert.ok(
  capacity(timed, '2026-12-30').warnings.some((item) => item.includes('insufficient time before deadline')),
);
assert.equal(capacity(timed, '2026-12-30').shortfall, 0);
assert.ok(distribute(context([task('past', { deadline: '2026-12-29' })]), ['2026-12-30']).unplaced.past);

// No history or learned data is required by any assistance action (J).
const blank = context([task('plain')]);
assert.equal(suggest(blank, '2026-12-30').length, 1);
assert.equal(distribute(blank, ['2026-12-30']).allocations.length, 1);
assert.equal(relieve(blank, '2026-12-30', ['2026-12-31']).allocations.length, 0);
blank.now = new Date('2026-12-30T23:00:00');
blank.plan.availability['2026-12-30'] = 120;
assert.equal(capacity(blank, '2026-12-30').available, 0);
const midnight = context([task('tomorrow', { deadline: '2026-12-31T00:00' })]);
midnight.now = new Date('2026-12-31T00:00:00');
assert.ok(distribute(midnight, ['2026-12-31']).unplaced.tomorrow);

// Overlapping and adjacent commitments consume only their union, clipped to
// work hours and the current minute. A later gap survives a small day cap.
const today = '2026-12-30';
const tomorrow = '2026-12-31';
const block = (start: number, end: number, date = today) => ({
  id: String(start),
  title: 'Interview',
  date,
  start,
  end,
});
const booked = context([task('long', { durationMinutes: 40 })], [placement('long')]);
booked.plan.blocks = [
  block(935, 955),
  block(890, 910),
  block(925, 940),
  block(930, 932),
  block(955, 960),
  block(1010, 1050),
  block(1040, 1060),
];
const openWindows = [
  { start: 910, end: 925 },
  { start: 960, end: 1010 },
];
assert.deepEqual(capacity(booked, today).windows, openWindows);
assert.equal(capacity(booked, today).available, 65);
booked.plan.availability[today] = 45;
const capped = capacity(booked, today);
assert.equal(capped.available, 45);
assert.equal(capped.target, 36);
assert.deepEqual(capped.windows, openWindows);
assert.deepEqual(capped.slots, [{ taskId: 'long', start: 960, end: 1000 }]);
booked.now = new Date('2026-12-30T16:15:00');
assert.equal(capacity(booked, today).available, 35);
assert.deepEqual(capacity(booked, today).unscheduledIds, ['long']);

// Three one-hour windows cannot hold a single two-hour task, even with
// enough total capacity and a 20% buffer. Help moves only that task.
const split = context([task('deep', { durationMinutes: 120 }), task('email', { durationMinutes: 15 })]);
split.now = new Date('2026-12-30T09:00:00');
split.plan.blocks = [block(600, 660), block(720, 780), block(840, 1020)];
assert.equal(capacity(split, today).available, 180);
assert.equal(suggest(split, today).find((item) => item.task.id === 'deep')?.fits, false);
assert.equal(
  distribute(split, [today, tomorrow]).allocations.find((a) => a.taskId === 'deep')?.date,
  tomorrow,
);
split.plan.allocations = [placement('deep'), placement('email', today, 1)];
const fragmented = capacity(split, today);
assert.equal(fragmented.shortfall, 0);
assert.equal(fragmented.conflicts, 1);
assert.deepEqual(fragmented.unscheduledIds, ['deep']);
assert.deepEqual(fragmented.slots, [{ taskId: 'email', start: 540, end: 555 }]);
const rebalanced = relieve(split, today, [tomorrow]);
assert.equal(rebalanced.allocations.find((a) => a.taskId === 'deep')?.date, tomorrow);
assert.equal(rebalanced.allocations.find((a) => a.taskId === 'email')?.date, today);
split.plan.allocations[0].locked = true;
assert.deepEqual(relieve(split, today, [tomorrow]).allocations, split.plan.allocations);

// A deadline reservation survives a fragmented earlier placement.
split.data.quickNotes[0].deadline = tomorrow;
assert.equal(capacity(split, tomorrow).reserved, 120);
split.plan.blocks = [];
assert.equal(capacity(split, tomorrow).reserved, 0);

// A committed interview takes precedence over a timed deadline. Earlier
// work and unplanned due reservations use the same chronological cursor.
const cutoff = context(
  [task('first', { durationMinutes: 20 }), task('send', { deadline: '16:30', durationMinutes: 30 })],
  [placement('first')],
);
cutoff.plan.blocks = [block(920, 960)];
assert.deepEqual(capacity(cutoff, today).slots, [
  { taskId: 'first', start: 900, end: 920 },
  { taskId: 'send', start: 960, end: 990 },
]);
cutoff.plan.blocks = [block(920, 961)];
assert.deepEqual(capacity(cutoff, today).unscheduledIds, ['send']);
assert.equal(capacity(cutoff, today).reserved, 30);
assert.ok(distribute(cutoff, [today]).unplaced.send);

// A day over its realistic limit can be lightened before it is over capacity.
const tight = context(
  [task('one'), task('two', { priority: 'low' })],
  [placement('one'), placement('two', today, 1)],
);
assert.equal(capacity(tight, today).shortfall, 0);
assert.equal(relieve(tight, today, [tomorrow]).allocations.find((a) => a.taskId === 'two')?.date, tomorrow);
assert.equal(capacity(tight, today).available, 120);
console.log(
  'Planning rules: capacity, deterministic suggestions, selected distribution and relief scenarios passed.',
);
