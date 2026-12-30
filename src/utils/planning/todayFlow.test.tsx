import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayAgenda } from '../../components/Dashboard/TodayAgenda';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import { remainingMeetings, timeHorizon } from './horizon';
import { emptyPlan, type Context } from './types';
import { capacity, rangeBudget } from './rules';
import { todayFlow } from './todayFlow';

const date = '2027-01-04';
const notes = ['Acquisition', 'Funding', 'Cash', 'Hiring'].map((text, i) => ({
  id: text,
  text,
  createdAt: 1,
  isDone: false,
  durationMinutes: [120, 15, 30, 30][i],
  deadline: i === 2 ? date + 'T13:45' : undefined,
}));
const blocks = [
  [960, 1020],
  [810, 870],
  [885, 930],
  [1080, 1140],
  [815, 855],
].map(([start, end], i) => ({
  id: String(i),
  title: ['Cedar', 'Board', 'Investor', 'CFO', 'Concurrent'][i],
  start,
  end,
  date,
}));
const ctx: Context = {
  now: new Date(date + 'T13:00:00'),
  plan: {
    ...emptyPlan(),
    blocks,
    allocations: notes.map(({ id }, order) => ({ taskId: id, date, order, locked: false })),
  },
  protectedIds: [],
  excluded: [],
  data: {
    ...DEFAULT_SEED_DATA,
    quickNotes: notes,
    settings: { ...DEFAULT_SEED_DATA.settings, daySchedule: { workDays: [1], startHour: 9, endHour: 19 } },
  },
};
const budget = capacity(ctx, date);
const range = { start: new Date('2027-01-03T00:00:00'), end: new Date('2027-01-05T00:00:00') };
assert.deepEqual(rangeBudget(ctx, range), { available: 135, required: 195, conflicts: 2 });
const horizon = { ctx, budget };
const flow = todayFlow(notes, ctx.now, null, undefined, horizon);
// A tight real deadline stays visible even if the remaining work cannot fit.
assert.equal(flow.active?.id, 'Cash');
assert.deepEqual(flow.queue.map(t => t.id), ['Funding', 'Hiring', 'Acquisition']);
assert.equal(todayFlow(notes, ctx.now, 'Acquisition', undefined, horizon).active?.id, 'Acquisition');
assert.equal(todayFlow(notes, ctx.now, null, 'Cash', horizon).active?.id, 'Cash');
assert.equal(todayFlow(notes, ctx.now, null, undefined).active, notes[0]);
const markup = renderToStaticMarkup(<TodayAgenda ctx={ctx} budget={budget} />);
assert.deepEqual(
  remainingMeetings(ctx).map((b) => b.title),
  ['Board', 'Concurrent', 'Investor', 'Cedar', 'CFO'],
);
assert.match(markup, /Overlapping meetings/);
assert.match(markup, /Board/);
assert.match(markup, /Investor/);
assert.doesNotMatch(markup, /Projected|Funding|Hiring|Acquisition|Cash/);
ctx.now = new Date(date + 'T13:35:00');
const [featured, following] = remainingMeetings(ctx);
assert.equal(timeHorizon(ctx, capacity(ctx, date), undefined, undefined, featured.id).next?.id, following.id);
const during = todayFlow(notes, ctx.now, null, undefined, { ctx, budget: capacity(ctx, date) });
assert.equal(during.active, undefined);
assert.ok(during.queue.length > 0);
ctx.now = new Date(date + 'T14:30:00');
assert.equal(remainingMeetings(ctx)[0].title, 'Investor');
ctx.now = new Date(date + 'T19:00:00');
const closed = todayFlow(notes, ctx.now, null, undefined, { ctx, budget: capacity(ctx, date) });
assert.equal(closed.current, undefined);
assert.equal(closed.queue.length + Number(!!closed.active), 4);
assert.equal(remainingMeetings(ctx).length, 0);
ctx.now = new Date('2027-01-05T00:00:00');
assert.equal(remainingMeetings(ctx).length, 0);
console.log('Today agenda, active work, real deadlines, meeting boundaries and closed hours passed.');
