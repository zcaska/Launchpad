import assert from 'node:assert/strict';
import type { EnergyEntry, Phase } from './types';
import { energyFor, energyHistory, energyPatterns, recordEnergy, removeEnergyEntry, sanitizeEnergy } from './energy';

const entry = (date: string, value = 4, phase: Phase = 'morning'): EnergyEntry => ({ date, phase, value });
const days = (values: number[], phase: Phase = 'morning') => values.map((value, index) =>
  entry(`2026-12-${String(20 + index).padStart(2, '0')}`, value, phase));

assert.deepEqual(sanitizeEnergy(undefined), []);
assert.deepEqual(sanitizeEnergy({}), []);
assert.deepEqual(sanitizeEnergy([
  null, [], {}, entry('2026-02-30'), entry('2026-2-20'), entry('2026-12-20', 0),
  entry('2026-12-20', 6), entry('2026-12-20', 2.5), entry('2026-12-20', NaN),
  { date: '2026-12-20', phase: 'afternoon', value: 2 },
  { date: '2026-12-20', phase: 'noon', value: '2' },
  entry('2026-12-20', 2), entry('2026-12-20', 5), entry('2026-12-21', 3, 'night'),
  { ...entry('2024-02-29', 1, 'noon'), extra: true },
]), [entry('2024-02-29', 1, 'noon'), entry('2026-12-20', 5), entry('2026-12-21', 3, 'night')]);

const original = [entry('2026-12-20', 2)];
const recorded = recordEnergy(original, '2026-12-20', 'morning', 5);
assert.deepEqual(recorded, [entry('2026-12-20', 5)]);
assert.deepEqual(original, [entry('2026-12-20', 2)], 'recording does not mutate caller state');
assert.deepEqual(recordEnergy(recorded, '2026-12-21', 'noon', 7), recorded);
assert.deepEqual(removeEnergyEntry([...recorded, entry('2026-12-20', 3, 'noon')], '2026-12-20', 'morning'), [entry('2026-12-20', 3, 'noon')]);
assert.deepEqual(energyHistory([entry('2026-12-20'), entry('2026-12-21', 1, 'night'), entry('2026-12-21', 3)]),
  [entry('2026-12-21', 3), entry('2026-12-21', 1, 'night'), entry('2026-12-20')]);

assert.equal(energyFor([], '2026-12-30', 'morning'), undefined);
assert.equal(energyFor(days([4, 4, 4, 4]), '2026-12-30', 'morning'), undefined, 'four arbitrary dates are sparse');
assert.equal(energyFor(days([4, 4, 4, 4, 4]), '2026-12-30', 'morning'), 4);
assert.equal(energyFor(days([1, 1, 1, 1, 1]), '2026-12-30', 'morning'), 2, 'historical lows stay conservative');
assert.equal(energyFor(days([5, 5, 5, 5, 5]), '2026-12-30', 'morning'), 4, 'historical highs stay conservative');
assert.equal(energyFor(days([2, 3, 3, 2, 3]), '2026-12-30', 'morning'), 3);
assert.equal(energyFor(days([1, 5, 4, 2, 5]), '2026-12-30', 'morning'), undefined, 'noisy days stay neutral');
assert.equal(energyFor(days([4, 4, 4, 4, 4], 'night'), '2026-12-30', 'morning'), undefined, 'phases never leak');
assert.equal(energyFor(days([4, 4, 4, 4, 4]), '2026-12-20', 'noon'), undefined, 'future history never supplies estimates');
assert.equal(energyFor(days([4, 4, 4, 4, 4]), '2027-01-30', 'morning'), undefined, 'old history does not imply current energy');
assert.equal(energyFor([...days([5, 5, 5, 5, 5]), entry('2026-12-30', 1), entry('2026-12-30', 2)], '2026-12-30', 'morning'), 2, 'latest explicit input always wins');
assert.equal(energyFor([...days([1, 1, 1, 1, 1]), entry('2026-12-30', 5)], '2026-12-30', 'morning'), 5);
assert.equal(energyFor([...days([4, 4, 4, 4, 4]), entry('2026-12-30', 1, 'noon')], '2026-12-30', 'morning'), 4, 'current input is phase-specific');
assert.equal(energyFor([...days([4, 4, 4, 4, 4]), entry('2026-12-31', 1)], '2026-12-30', 'morning'), 4);
assert.equal(energyFor(Array(8).fill(entry('2026-12-20', 4)), '2026-12-30', 'morning'), undefined, 'duplicate input is one day');
assert.equal(energyFor(days([4, 4, 4, 4, 4]), '2026-02-30', 'morning'), undefined);

// December 30, 2026 is Wednesday. Weekday-specific history needs four separate weeks.
const wednesdays = ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23'].map(date => entry(date, 2));
assert.equal(energyFor(wednesdays, '2026-12-30', 'morning'), 2);
const oldWednesdays = ['2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09'].map(date => entry(date, 1));
assert.equal(energyFor([...oldWednesdays, entry('2026-12-29', 5)], '2026-12-30', 'morning'), undefined,
  'a recent Tuesday cannot refresh a stale Wednesday pattern');
assert.equal(energyFor([...days([4, 4, 4, 4, 4]), ...wednesdays.slice(1)], '2026-12-30', 'morning'), undefined, 'three weekdays do not override mixed evidence');
assert.equal(energyFor([...days([5, 5, 5, 5, 5]), ...wednesdays], '2026-12-30', 'morning'), 2, 'repeated weekday evidence can differ from other days');
assert.equal(energyFor([...days([4, 4, 4, 4, 4]), ...wednesdays.map((item, index) => ({ ...item, value: index % 2 ? 5 : 1 }))], '2026-12-30', 'morning'), undefined, 'noisy matching weekdays do not fall back to a misleading general tendency');
const patterns = energyPatterns([...days([4, 4, 4, 4, 4]), entry('2026-12-30', 1)], '2026-12-30');
assert.equal(patterns[0].value, 4, 'patterns describe prior days, separate from today’s explicit override');
assert.equal(patterns[0].count, 6);
assert.equal(patterns[1].value, undefined);
assert.deepEqual(energyPatterns([], '2026-12-30').map(pattern => pattern.value), [undefined, undefined, undefined, undefined]);
console.log('Energy tests passed');
