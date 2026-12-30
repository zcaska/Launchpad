import assert from 'node:assert/strict';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import type { AppData, QuickNote } from '../../types';
import { sanitizeAppData } from '../storage';
import { activateEconomy } from '../castleEconomy';
import { registerPartialProgress } from '../taskReflection';
import { loggedMinutes, remaining } from './rules';

const submitted = new Date(2026, 10, 10, 12);
const baseTask: QuickNote = { id: 'ordinary', text: 'Work', isDone: false, createdAt: 1, durationMinutes: 120 };
const data = (task: QuickNote): AppData => ({ ...DEFAULT_SEED_DATA, quickNotes: [task] });
const entry = { taskId: 'ordinary', date: '2026-11-10', id: 'log-a', minutes: 25 };

const first = registerPartialProgress(data(baseTask), entry, submitted);
assert.deepEqual(first.quickNotes[0].workLog, [{ id: 'log-a', date: entry.date, minutes: 25 }]);
assert.equal(first.castleEconomy, undefined, 'ordinary progress does not create a Castle economy');
assert.deepEqual(first.gamification, DEFAULT_SEED_DATA.gamification, 'ordinary progress does not award XP');
assert.deepEqual(first.growthHistory, DEFAULT_SEED_DATA.growthHistory, 'ordinary progress does not mutate growth');
assert.equal(loggedMinutes(first.quickNotes[0]), 25);
assert.equal(remaining(first.quickNotes[0]), 95);
assert.equal(registerPartialProgress(first, entry, submitted), first, 'replay is idempotent');

const mixed: QuickNote = {
  ...baseTask,
  partialMinutes: 20,
  pendingProgress: [{ id: 'castle-pending', date: '2026-11-09', minutes: 15 }],
  workLog: [{ id: 'ordinary-log', date: '2026-11-08', minutes: 10 }],
};
assert.equal(loggedMinutes(mixed), 45, 'Castle and ordinary manual time are all counted once');
assert.equal(remaining(mixed), 75);
assert.equal(loggedMinutes({ ...mixed, workLog: [...mixed.workLog!, mixed.workLog![0]] }), 45, 'duplicate IDs do not inflate planned progress');

const maxed: QuickNote = { ...baseTask, workLog: [{ id: 'at-limit', date: '2026-11-09', minutes: 525600 }] };
const maxedData = data(maxed);
assert.throws(() => registerPartialProgress(maxedData, entry, submitted), /exceeds/);
assert.equal(registerPartialProgress(maxedData, { ...entry, id: 'at-limit', date: '2026-11-09' }, submitted), maxedData, 'replaying a capped ordinary log stays harmless');
for (const [id, date] of [['committed-task', '2026-11-10']] as const) {
  const committed: QuickNote = { ...baseTask, id };
  const economy = activateEconomy(1000, date);
  const guarded: AppData = { ...data(committed), castleEconomy: {
    ...economy,
    commitments: [{ id, title: id, date, estimatedValueCents: 1000, estimatedMinutes: 60, completed: false }],
  } };
  const invalid = registerPartialProgress(guarded, { ...entry, taskId: id, date: '2026-11-09' }, submitted);
  assert.equal(invalid, guarded, 'an invalid date for a committed task cannot fall back to ordinary logging');
  assert.equal(invalid.quickNotes[0].workLog, undefined);
}

const castleTask: QuickNote = { ...baseTask, workLog: [{ id: 'ordinary-before-castle', date: '2026-11-09', minutes: 25 }] };
const castleEconomy = activateEconomy(1000, '2026-11-10');
const castleData: AppData = {
  ...data(castleTask),
  settings: { ...DEFAULT_SEED_DATA.settings, dailyReviewRequired: false },
  castleEconomy: { ...castleEconomy, commitments: [{ id: castleTask.id, title: castleTask.text, date: '2026-11-10', estimatedValueCents: 1000, estimatedMinutes: 60, completed: false }] },
};
const paid = registerPartialProgress(castleData, { ...entry, minutes: 10 }, submitted);
assert.equal(paid.quickNotes[0].partialMinutes, 10, 'Castle partial totals exclude earlier ordinary work');
assert.equal(loggedMinutes(paid.quickNotes[0]), 35, 'planning still includes paid and ordinary time together');

const persisted = sanitizeAppData({ ...first, quickNotes: first.quickNotes }, false);
assert.deepEqual(persisted.quickNotes[0].workLog, first.quickNotes[0].workLog, 'ordinary progress survives storage normalization');
const corrupt = sanitizeAppData({ ...first, quickNotes: [{ ...baseTask, workLog: [entry, { ...entry, minutes: 0 }, { ...entry, id: 'bad-date', date: '2026-02-30' }] }] }, false);
assert.deepEqual(corrupt.quickNotes[0].workLog, [{ id: 'log-a', date: entry.date, minutes: 25 }], 'storage keeps only valid unique work logs');

console.log('planning progress tests passed');
