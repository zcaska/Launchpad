import assert from 'node:assert/strict';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import { applyPlan, carriedDays, todayQueue, reviewRows, sourceKey } from './session';
import { emptyPlan } from './types';
import { cleanPlanning } from './storage';
import { sanitizeAppData } from '../storage';

const now = new Date(2026, 11, 29, 15);
const day = '2026-12-29';
const tasks = ['undated', 'friday', 'due', 'late'].map((id, i) => ({
  id,
  text: id,
  isDone: false,
  createdAt: 1,
  deadline: [undefined, '2027-01-01', day, '2026-12-28'][i],
}));
const data = { ...DEFAULT_SEED_DATA, quickNotes: tasks };
const plan = {
  ...emptyPlan(),
  allocations: ['friday', 'undated'].map((taskId, order) => ({
    taskId,
    order,
    date: day,
    locked: false,
  })),
};
const draft = { plan, excluded: [], source: sourceKey(data, now, []) };
assert.deepEqual(JSON.parse(draft.source)[4][0], ['undated', false, null, null, null, null, null, 'undated']);
const logged = tasks.map((task) =>
  task.id === 'friday' ? { ...task, workLog: [{ id: 'log', date: day, minutes: 5 }] } : task,
);
assert.notEqual(sourceKey({ ...data, quickNotes: logged }, now, []), draft.source);
assert.deepEqual(
  todayQueue(tasks, undefined, now).map((t) => t.id),
  ['due'],
);
const accepted = applyPlan(data, draft, now, []);
const simultaneousChange = { ...accepted, planning: { ...accepted.planning!, buffer: 35 } };
assert.equal(
  applyPlan(simultaneousChange, { ...draft, source: sourceKey(accepted, now, []) }, now, []),
  simultaneousChange,
  'a different plan at the same revision cannot be overwritten by a stale device draft',
);
assert.deepEqual(
  reviewRows({ ...accepted, quickNotes: logged }, day).map((row) => row.result),
  ['Partially worked on', 'Unfinished'],
);
assert.equal(accepted.quickNotes, tasks);
assert.equal(accepted.castleEconomy, data.castleEconomy);
assert.equal(accepted.dailyFocus, data.dailyFocus);
assert.equal(applyPlan(accepted, draft, now, []), accepted);
assert.equal(applyPlan(data, draft, now, ['friday']), data);
const edited = { ...data, quickNotes: tasks.map((t) => ({ ...t, durationMinutes: 90 })) };
assert.equal(applyPlan(edited, draft, now, []), edited);
assert.equal(applyPlan(data, draft, new Date(2026, 11, 30), []), data);
const reloaded = sanitizeAppData(JSON.parse(JSON.stringify(accepted)), false);
assert.deepEqual(
  todayQueue(reloaded.quickNotes, reloaded.planning, now).map((t) => t.id),
  ['friday', 'undated', 'late', 'due'],
);
const revised = applyPlan(
  accepted,
  {
    ...draft,
    source: sourceKey(accepted, now, []),
    plan: {
      ...plan,
      allocations: [
        { ...plan.allocations[0], date: '2026-12-30' },
        plan.allocations[1],
        { ...plan.allocations[1], taskId: 'due', order: 2 },
      ],
    },
  },
  now,
  [],
);
const completed = tasks.map((t) => (t.id === 'undated' ? { ...t, isDone: true, completedOn: day } : t));
const cleaned = cleanPlanning(revised.planning!, completed);
assert.deepEqual(
  reviewRows({ ...revised, quickNotes: completed, planning: cleaned }, day).map((r) => [r.origin, r.result]),
  [
    ['Original plan', 'Moved to 2026-12-30'],
    ['Original plan', 'Completed'],
    ['Added later', 'Unfinished'],
  ],
);
assert.equal(
  cleanPlanning(cleaned, tasks).allocations.some((a) => a.taskId === 'undated'),
  false,
);
console.log('Planning acceptance, stale drafts, Today, reload and review passed.');

// Rollover is a deliberate decision, never a side effect of opening the next day.
const tomorrow = new Date(2026, 11, 30, 9);
assert.equal(todayQueue(tasks, accepted.planning, tomorrow).some(t => t.id === 'undated'), false);
const decisions = ['friday@2026-12-29', 'undated@2026-12-29'];
const resolved = applyPlan(accepted, {
  source: sourceKey(accepted, tomorrow, []),
  excluded: [],
  plan: {
    ...accepted.planning!,
    allocations: [{ ...plan.allocations[0], date: '2026-12-30' }],
    dismissed: decisions,
  },
}, tomorrow, []);
const restored = sanitizeAppData(JSON.parse(JSON.stringify(resolved)), false);
assert.deepEqual(restored.planning?.dismissed, decisions);
assert.deepEqual(restored.planning?.allocations.map(a => [a.taskId, a.date]), [['friday', '2026-12-30']]);
assert.deepEqual(restored.quickNotes.map(t => t.id), tasks.map(t => t.id));
assert.equal(restored.quickNotes.find(t => t.id === 'friday')?.deadline, '2027-01-01');
console.log('Rollover reschedule and backlog decisions survive reload.');

const repeated = {
  ...plan,
  history: [26, 26, 27, 28, 29].map((d, i) => ({
    at: +new Date(2026, 11, d, 8 + i),
    allocations: [{ ...plan.allocations[0], date: '2026-12-' + d }],
  })),
};
assert.equal(carriedDays(repeated, tasks[1], day), 3, 'exclude today and duplicate same-day edits');
assert.equal(carriedDays(repeated, logged[1], day), 0, 'recorded progress resets the cue');
assert.equal(carriedDays(repeated, { ...tasks[1], isDone: true }, day), 0);
const movedEarly = { ...repeated, history: [...repeated.history] };
movedEarly.history[1] = { ...repeated.history[1], allocations: [] };
assert.equal(carriedDays(movedEarly, tasks[1], day), 2, 'a task removed before midnight did not carry over');
