import assert from 'node:assert/strict';
import { emptyPlan } from '../utils/planning/types';
import { reconcilePlanningAndEnergy } from './cloudPlanningMigration';

const one = { date: '2026-12-01', phase: 'morning' as const, value: 2 };
const two = { date: '2026-12-02', phase: 'night' as const, value: 4 };
const plan = { ...emptyPlan(), availability: { '2026-12-01': 60 } };
const otherPlan = { ...emptyPlan(), availability: { '2026-12-01': 90 } };
const empty = { planning: undefined, energy: [] };
const left = { planning: plan, energy: [one] };
const right = { planning: undefined, energy: [two] };
assert.deepEqual(reconcilePlanningAndEnergy(undefined, left, right), { kind: 'ready', planning: plan, energy: [one, two] });
assert.deepEqual(reconcilePlanningAndEnergy(undefined, left, { planning: otherPlan, energy: [] }), { kind: 'conflict', planning: true, energy: [] });
assert.deepEqual(reconcilePlanningAndEnergy(left, empty, left), { kind: 'ready', planning: undefined, energy: [] });
const conflict = reconcilePlanningAndEnergy(left, { planning: otherPlan, energy: [{ ...one, value: 3 }] }, { planning: undefined, energy: [{ ...one, value: 5 }] });
assert.equal(conflict.kind, 'conflict');
assert.equal(conflict.kind === 'conflict' && conflict.planning, true);
assert.equal(conflict.kind === 'conflict' && conflict.energy.length, 1);
console.log('Planning and energy migration preserves conflicting local and remote state.');
