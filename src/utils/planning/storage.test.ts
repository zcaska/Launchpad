import assert from 'node:assert/strict';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import type { QuickNote } from '../../types';
import { emptyPlan } from './types';
import { cleanPlanning, sanitizePlanning, UnsupportedPlanningVersionError } from './storage';
import {
  clearAllLocalData,
  importDataFromJson,
  loadAppData,
  saveAppData,
  sanitizeAppData,
  STORAGE_BACKUP_KEY,
  STORAGE_KEY,
} from '../storage';

const tasks: QuickNote[] = [
  { id: 'a', text: 'A', isDone: false, createdAt: 1 },
  { id: 'b', text: 'B', isDone: true, createdAt: 1 },
];
const allocation = { taskId: 'a', date: '2026-12-29', order: 1, locked: true };
const plan = {
  ...emptyPlan(),
  allocations: [allocation],
  availability: { '2026-12-29': 120 },
  history: [{ at: 1, allocations: [allocation] }],
};
const data = { ...DEFAULT_SEED_DATA, quickNotes: tasks, planning: plan };
assert.equal(sanitizeAppData(DEFAULT_SEED_DATA, false).planning, undefined);
assert.deepEqual(importDataFromJson(JSON.stringify(data), false).planning, plan);
const block = { id: 'a', title: 'Interview', date: '2027-01-04', start: 900, end: 960 };
const overlapping = { ...block, id: 'b', title: 'Call', start: 930 };
const withBlocks = { ...plan, blocks: [block, overlapping] };
assert.deepEqual(
  importDataFromJson(JSON.stringify({ ...data, planning: withBlocks }), false).planning,
  withBlocks,
);
assert.equal(cleanPlanning(withBlocks, tasks), withBlocks);
assert.deepEqual(cleanPlanning(withBlocks, []).blocks, withBlocks.blocks);
const { blocks: _, ...legacyPlan } = withBlocks;
assert.equal('blocks' in sanitizePlanning(legacyPlan, tasks)!, false);
assert.deepEqual(
  sanitizePlanning(
    {
      ...plan,
      blocks: [
        null,
        { ...block, id: '' },
        { ...block, title: ' ' },
        { ...block, date: '2027-02-30' },
        { ...block, start: -1 },
        { ...block, start: 930.5 },
        { ...block, start: '900' },
        { ...block, start: 960 },
        { ...block, end: 800 },
        { ...block, end: 1441 },
        { ...block, title: '  Interview  ' },
        { ...block, title: 'Duplicate' },
        { ...overlapping, start: 0, end: 1440 },
      ],
    },
    tasks,
  )?.blocks,
  [block, { ...overlapping, start: 0, end: 1440 }],
);
assert.throws(() => sanitizePlanning({ version: 2 }, tasks), UnsupportedPlanningVersionError);
const repaired = sanitizePlanning(
  {
    ...plan,
    buffer: Infinity,
    revision: -1,
    allocations: [
      allocation,
      { ...allocation, date: '2026-12-30' },
      { ...allocation, taskId: 'b' },
      { ...allocation, taskId: 'missing' },
    ],
    availability: { '2026-02-30': 30, '2026-12-29': 0, '2026-12-30': Infinity, '2026-12-31': -1 },
  },
  tasks,
)!;
assert.deepEqual(repaired.allocations, [allocation]);
assert.deepEqual(repaired.availability, { '2026-12-29': 0 });
assert.equal(repaired.buffer, 20);
assert.equal(repaired.revision, 0);
assert.equal(cleanPlanning(plan, tasks), plan);
const completed = cleanPlanning(
  plan,
  tasks.map((task) => ({ ...task, isDone: true })),
);
assert.deepEqual(completed.allocations, []);
assert.equal(completed.revision, 1);
assert.equal(completed.history[0].allocations.length, 1);
assert.deepEqual(cleanPlanning(completed, tasks).allocations, [], 'reopening never revives history');
assert.deepEqual(
  cleanPlanning(plan, []).history[0].allocations,
  [],
  'deleted tasks leave no historical references',
);
assert.equal(
  sanitizePlanning(
    { ...plan, history: Array.from({ length: 40 }, (_, at) => ({ at, allocations: [allocation] })) },
    tasks,
  )?.history.length,
  30,
);

const cache = new Map<string, string>();
let fail = false;
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (fail) throw new Error('fixture failure');
      cache.set(key, value);
    },
    removeItem: (key: string) => cache.delete(key),
    key: (index: number) => [...cache.keys()][index] ?? null,
    get length() {
      return cache.size;
    },
  },
});
loadAppData();
assert.equal(saveAppData(data), true);
assert.deepEqual(loadAppData().planning, plan);
const saved = cache.get(STORAGE_KEY);
assert.equal(cache.get(STORAGE_BACKUP_KEY), saved);
fail = true;
assert.equal(saveAppData({ ...data, planning: { ...plan, revision: 2 } }), false);
assert.equal(cache.get(STORAGE_KEY), saved);
assert.equal(cache.get(STORAGE_BACKUP_KEY), saved);
fail = false;
assert.equal(clearAllLocalData().planning, undefined);
assert.equal(loadAppData().planning, undefined);
const future = JSON.stringify({ ...data, planning: { version: 99 } });
cache.set(STORAGE_KEY, future);
assert.throws(() => loadAppData(), UnsupportedPlanningVersionError);
assert.equal(saveAppData(DEFAULT_SEED_DATA), false);
assert.equal(cache.get(STORAGE_KEY), future);
console.log(
  'Planning sanitation, lifecycle, backup roundtrip, failed-write preservation, reset and future-version guards passed.',
);
