import assert from 'node:assert/strict';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import { emptyPlan, type Context } from './types';
import { reviewRisks } from './reviewRisks';

const now = new Date(2026, 11, 30, 15, 0);
const tasks = [
  {
    id: 'cash',
    text: 'Cash approval',
    createdAt: 1,
    isDone: false,
    priority: 'urgent' as const,
    durationMinutes: 30,
    deadline: '15:15',
  },
  {
    id: 'routine',
    text: 'Routine cleanup',
    createdAt: 2,
    isDone: false,
    priority: 'low' as const,
    durationMinutes: 30,
  },
  {
    id: 'tomorrow',
    text: 'Tomorrow deliverable',
    createdAt: 3,
    isDone: false,
    priority: 'high' as const,
    durationMinutes: 30,
    deadline: '2026-12-31',
  },
];
const base: Context = {
  now,
  plan: {
    ...emptyPlan(),
    blocks: [{ id: 'call', title: 'Client call', date: '2026-12-30', start: 15 * 60, end: 17 * 60 }],
  },
  protectedIds: [],
  excluded: [],
  data: {
    ...DEFAULT_SEED_DATA,
    quickNotes: tasks,
    settings: {
      ...DEFAULT_SEED_DATA.settings,
      daySchedule: { workDays: [1, 2, 3, 4, 5], startHour: 9, endHour: 17 },
    },
  },
};

const risks = reviewRisks(base);
assert.deepEqual(
  risks.map((risk) => risk.task.id),
  ['cash'],
);
assert.match(risks[0].reason, /No time before today at/);
assert.equal(risks[0].action, 'pick');

// Skipping the task never hides its hard cutoff.
const excluded = reviewRisks({ ...base, excluded: ['cash', 'routine'] });
assert.deepEqual(
  excluded.map((risk) => risk.task.id),
  ['cash'],
);
assert.match(excluded[0].reason, /No time before/);
assert.deepEqual(
  reviewRisks({ ...base, data: { ...base.data, quickNotes: tasks.filter((task) => task.id !== 'cash') } }),
  [],
);

// A due today task remains visible even when its day is otherwise unchanged.
const dueToday: Context = {
  ...base,
  plan: { ...base.plan, allocations: [{ taskId: 'cash', date: '2026-12-30', order: 0, locked: false }] },
};
const deadlineRisks = reviewRisks(dueToday);
assert.equal(deadlineRisks.length, 1);
assert.match(deadlineRisks[0].reason, /No time before today at/);
assert.equal(deadlineRisks[0].action, 'day');

// Do not flag feasible future deadlines unless auto-planning actually left them out.
const futureRisk = reviewRisks({ ...base, excluded: ['tomorrow', 'routine'] });
assert.deepEqual(
  futureRisk.map((risk) => risk.task.id),
  ['cash'],
);

const latePlacement: Context = {
  ...base,
  plan: { ...base.plan, allocations: [{ taskId: 'tomorrow', date: '2027-01-02', order: 0, locked: false }] },
};
const lateRisk = reviewRisks(latePlacement);
const lateTaskRisk = lateRisk.find((risk) => risk.task.id === 'tomorrow');
assert.ok(lateTaskRisk);
assert.match(lateTaskRisk.reason, /Scheduled after deadline/);
assert.doesNotMatch(lateTaskRisk.reason, /2026-12-31T/);
assert.deepEqual(
  reviewRisks(base, { tomorrow: 'No fit', routine: 'No fit' }).map((r) => r.task.id),
  ['cash', 'tomorrow'],
);
const earlier = { ...dueToday, now: new Date(2026, 11, 30, 12) };
assert.deepEqual(reviewRisks(earlier), []);
assert.equal(reviewRisks({ ...dueToday, now: new Date(2026, 11, 30, 15, 20) })[0].action, 'edit');
