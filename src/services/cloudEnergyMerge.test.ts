import assert from 'node:assert/strict';
import { mergeCloudEnergy } from './cloudEnergyMerge';
import type { EnergyEntry } from '../utils/planning/types';

const rating = (date: string, value: number): EnergyEntry => ({ date, phase: 'morning', value });
const a = rating('2026-12-01', 1);
const b = rating('2026-12-02', 4);
const changed = { ...a, value: 3 };
const remoteChange = { ...a, value: 5 };
assert.deepEqual(mergeCloudEnergy(undefined, [a], [b]), { entries: [a, b], conflicts: [] });
assert.deepEqual(mergeCloudEnergy(undefined, [a], [changed]), {
  entries: undefined, conflicts: [{ date: a.date, phase: a.phase, local: a, remote: changed }],
});
assert.deepEqual(mergeCloudEnergy([a], [changed], [a, b]), { entries: [changed, b], conflicts: [] });
assert.deepEqual(mergeCloudEnergy([a], [], [a, b]), { entries: [b], conflicts: [] });
assert.deepEqual(mergeCloudEnergy([a], [], [remoteChange]), {
  entries: undefined, conflicts: [{ date: a.date, phase: a.phase, local: undefined, remote: remoteChange }],
});
assert.deepEqual(mergeCloudEnergy([a], [changed], [remoteChange]), {
  entries: undefined, conflicts: [{ date: a.date, phase: a.phase, local: changed, remote: remoteChange }],
});
assert.deepEqual(mergeCloudEnergy([a], [], []), { entries: [], conflicts: [] });
assert.throws(() => mergeCloudEnergy(undefined, [a, { ...a, value: 3 }], []), /invalid or duplicate/);
assert.throws(() => mergeCloudEnergy(undefined, [{ ...a, value: 8 }], []), /invalid or duplicate/);
const futureRating = { ...a, extra: 'future data' };
assert.throws(() => mergeCloudEnergy(undefined, [futureRating], []), /unrecognized/);
console.log('Energy migration and concurrent edit safeguards passed.');
