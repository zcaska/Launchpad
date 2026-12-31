// Run with npx tsx tests/reviews/executiveReminders.tsx. Synthetic local times only.
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_SEED_DATA } from '../../src/data/seedData';
import TimeHorizon from '../../src/components/Plan/TimeHorizon';
import { activateEconomy, commitTask } from '../../src/utils/castleEconomy';
import { registerPartialProgress } from '../../src/utils/taskReflection';
import { capacity, remaining } from '../../src/utils/planning/rules';
import { sanitizePlanning } from '../../src/utils/planning/storage';
import { emptyPlan, type Context } from '../../src/utils/planning/types';

const date = '2027-03-08';
const task = { id: 'brief', text: 'Board brief', isDone: false, createdAt: 1, durationMinutes: 120 };
const block = { id: 'ny', title: 'New York board', date, start: 900, end: 960 };
const ctx: Context = {
  data: {
    ...DEFAULT_SEED_DATA,
    settings: {
      ...DEFAULT_SEED_DATA.settings,
      clockFormat: '24h',
      daySchedule: { startHour: 9, endHour: 17, workDays: [1, 2, 3, 4, 5] },
    },
    quickNotes: [task],
  },
  plan: { ...emptyPlan(), blocks: [block, { ...block, id: 'next', title: 'Treasury', start: 960, end: 990 }] },
  now: new Date(date + 'T12:55:00'),
  protectedIds: [],
  excluded: [],
};
function render(at: string) {
  const local = { ...ctx, now: new Date(date + 'T' + at) };
  const markup = renderToStaticMarkup(createElement(TimeHorizon, { ctx: local, budget: capacity(local, date), task }));
  console.log(at, markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  return markup;
}
assert.match(render('12:55'), /5m to start/);
assert.match(render('13:00'), /Start now/);
assert.match(render('14:59'), /15:00.*New York board/);
assert.match(render('15:00'), /until 16:00.*New York board/);
assert.match(render('16:00'), /until 16:30.*Treasury/);
assert.doesNotMatch(render('16:30'), /Treasury/);

// Probe missing capabilities without requiring them to stay missing.
const ny = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric' });
console.log('New York at 15:00 UTC before and after DST',
  ...['2027-03-08', '2027-03-15'].map(d => ny.format(new Date(d + 'T15:00Z'))));
const plan = sanitizePlanning({
  ...ctx.plan,
  blocks: [{ ...block, timeZone: 'America/New_York', recurrence: 'weekly' }],
}, [task]);
console.log('Fields surviving weekly series import', plan?.blocks);

const entry = { id: 'part', taskId: task.id, date, minutes: 45 };
const normal = registerPartialProgress(ctx.data, entry, ctx.now);
assert.equal(remaining(normal.quickNotes[0]), 75);
console.log('Minutes remaining with ordinary task', remaining(normal.quickNotes[0]));
const castleEconomy = commitTask(activateEconomy(5000, date), {
  id: task.id, title: task.text, date, estimatedValueCents: 2000,
});
const recorded = registerPartialProgress({ ...ctx.data, castleEconomy }, entry, ctx.now);
const tomorrow = '2027-03-09';
const next = capacity({
  ...ctx,
  data: recorded,
  now: new Date(tomorrow + 'T09:00'),
  plan: { ...ctx.plan, allocations: [{ taskId: task.id, date: tomorrow, order: 0, locked: false }] },
}, tomorrow);
console.log('Minutes carried with an explicit accountability commitment', next.planned);
assert.equal(next.planned, 75);
