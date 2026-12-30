import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import TimeHorizon, { focusDuration } from '../../components/Plan/TimeHorizon';
import type { AppData, QuickNote } from '../../types';
import { timeHorizon } from './horizon';
import { capacity } from './rules';
import { emptyPlan, type Context } from './types';

const day = '2027-01-04';
const task: QuickNote = {
  id: 'research',
  text: 'Research',
  isDone: false,
  createdAt: 1,
  durationMinutes: 130,
  partialMinutes: 10,
  timeSpentSeconds: 3600,
};
const ctx: Context = {
  data: {
    settings: { daySchedule: { startHour: 9, endHour: 17, workDays: [1] }, clockFormat: '24h' },
    quickNotes: [task],
  } as AppData,
  now: new Date(day + 'T12:55:00'),
  protectedIds: [],
  excluded: [],
  plan: {
    ...emptyPlan(),
    blocks: [{ id: 'interview', date: day, start: 900, end: 960, title: 'Interview' }],
  },
};
const check = (item = task, started?: number) => timeHorizon(ctx, capacity(ctx, day), item, started).work!;
const render = (item?: QuickNote, focusing = false) =>
  renderToStaticMarkup(<TimeHorizon ctx={ctx} budget={capacity(ctx, day)} task={item} focusing={focusing} />);

const started = +ctx.now;
assert.equal(check().needed, 120);
assert.equal(check().margin, 5);
assert.equal(check().latest, 780);
assert.doesNotMatch(render(task), /Start by|Start now|Longest opening/);
assert.match(render({ ...task, deadline: '14:57' }), /Deadline in 2h 2m/);
assert.match(render(), /Interview/);
assert.match(render(task, true), /0:00 in focus/);
assert.equal(focusDuration(9), '0:09');
assert.equal(focusDuration(125), '2:05');
assert.equal(focusDuration(3661), '1:01:01');
assert.equal(check({ ...task, deadline: '14:57' }).latest, 777);
assert.equal(check({ ...task, deadline: '12:30' }).overdue, true);
assert.doesNotMatch(render({ ...task, deadline: '12:30' }), /Deadline passed|time-horizon-work/);
assert.match(render({ ...task, deadline: '12:30' }), /Interview/);
assert.match(render({ ...task, deadline: '12:30' }, true), /0:00 in focus/);
assert.doesNotMatch(render({ ...task, deadline: '12:30' }, true), /Deadline passed/);
assert.equal(check({ ...task, durationMinutes: 10 }).needed, 0);

ctx.now = new Date(day + 'T13:00:00');
assert.doesNotMatch(render(task), /Start now|Start by/);
ctx.now = new Date(day + 'T13:15:00');
assert.equal(check().margin, -15);
assert.equal(check().latest, undefined);
assert.equal(check(task, started).margin, 5);
assert.equal(check(task, started).needed, 100);
const checking = { ...task, durationMinutes: 50 };
assert.equal(check(checking, started).halfway, true);
assert.equal(check(checking).halfway, false);
assert.equal(check(checking, started - 30 * 60000).overrun, 10);
assert.equal(check(checking, started - 30 * 60000).needed, 0);
assert.equal(task.partialMinutes, 10);
assert.doesNotMatch(render(task), /short|Start by/);
ctx.now = new Date(day + 'T14:45:00');
const brief = { ...task, durationMinutes: 40 };
assert.equal(check(brief).later, true);
assert.equal(check(brief).start, 960);
assert.equal(check(brief).latest, 990);
assert.doesNotMatch(render(brief), /Next opening|Start by/);
assert.equal(check({ ...brief, deadline: '15:45' }).latest, undefined);
ctx.plan.availability[day] = 20;
assert.equal(check(brief).margin, -10);
assert.equal(check(brief).capped, true);
ctx.now = new Date(day + 'T15:20:00');
assert.match(render(), /until 16:00/);
ctx.now = new Date(day + 'T17:00:00');
assert.equal(render(task), '');
assert.equal(render(), '');
console.log('Focus horizon, commitments, idle and active margin, deadlines and daily caps passed.');

// A later task with a deadline can use up the apparent slack of the first task.
const follow = { ...task, id: 'second', durationMinutes: 30, partialMinutes: 0, deadline: '15:00' };
const queue = {
  ...ctx,
  now: new Date(day + 'T12:25:00'),
  plan: {
    ...ctx.plan,
    availability: {},
    allocations: [{ taskId: task.id, date: day, locked: false, order: 0 }],
  },
  data: { ...ctx.data, quickNotes: [task, follow] },
};
assert.equal(timeHorizon(queue, capacity(queue, day), task).work?.margin, 5);
