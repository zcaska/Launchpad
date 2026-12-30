import assert from 'node:assert/strict';
import { cloudPlanningDraftKey, discardDraft, draftKey, readDraft, updateCloudDraft } from './session';
import { emptyPlan } from './types';

const entries = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => entries.get(key) ?? null,
  setItem: (key: string, value: string) => entries.set(key, value),
  removeItem: (key: string) => entries.delete(key),
} });
const userA = cloudPlanningDraftKey('https://one.supabase.co', 'account-a');
const userB = cloudPlanningDraftKey('https://one.supabase.co', 'account-b');
const otherProject = cloudPlanningDraftKey('https://two.supabase.co', 'account-a');
assert.notEqual(userA, userB);
assert.notEqual(userA, otherProject);
assert.notEqual(userA, draftKey);
const task = { id: 'task', text: 'Task', createdAt: 1, isDone: false };
const original = { source: 'original', excluded: [], plan: { ...emptyPlan(),
  allocations: [{ taskId: 'task', date: '2027-01-01', order: 0, locked: false }] } };
localStorage.setItem(userA, JSON.stringify(original));
assert.deepEqual(readDraft([task], userA), original);
assert.equal(readDraft([task], userB), undefined);
assert.equal(readDraft([task], otherProject), undefined);
assert.equal(readDraft([task]), undefined);
assert.equal(readDraft([], userA), undefined, 'missing tasks cannot silently truncate recovered work');
assert.equal(localStorage.getItem(userA), JSON.stringify(original), 'unrecoverable draft remains stored');
discardDraft(userB);
assert.ok(localStorage.getItem(userA), 'discarding another account does not erase the draft');
discardDraft(userA);
assert.equal(localStorage.getItem(userA), null);
console.log('Cloud preview drafts are isolated and preserve unrecoverable source data.');

// Any data removed by sanitation must leave the original untouched.
const damaged = { ...original, plan: { ...original.plan, blocks: [{ id: 'bad', title: 'Meeting', date: '2027-01-01', start: 80, end: 40 }] } };
localStorage.setItem(userA, JSON.stringify(damaged));
assert.equal(readDraft([task], userA), undefined);
assert.equal(localStorage.getItem(userA), JSON.stringify(damaged));
const unknown = { ...original, plan: { ...original.plan, futureField: 'preserve' } };
localStorage.setItem(userA, JSON.stringify(unknown));
assert.equal(readDraft([task], userA), undefined);
assert.equal(localStorage.getItem(userA), JSON.stringify(unknown));

let queue = Promise.resolve();
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_name: string, fn: () => unknown) => {
  const result = queue.then(fn);
  queue = result.then(() => undefined, () => undefined);
  return result;
} } } });
localStorage.removeItem(userA);
const race = await Promise.all([updateCloudDraft(userA, null, 'one'), updateCloudDraft(userA, null, 'two')]);
assert.deepEqual(race, ['saved', 'conflict']);
assert.equal(localStorage.getItem(userA), 'one');
assert.equal(await updateCloudDraft(userA, 'wrong', null), 'conflict');
assert.equal(localStorage.getItem(userA), 'one');
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
assert.equal(await updateCloudDraft(userA, 'one', 'new'), 'unavailable');
assert.equal(localStorage.getItem(userA), 'one');
console.log('Draft recovery rejects loss and atomic writes preserve concurrent edits.');
