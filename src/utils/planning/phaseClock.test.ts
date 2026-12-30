import assert from 'node:assert/strict';
import type { DaySchedule } from '../../types';
import { currentPhase, phaseTitle, phaseWindows, planningDate, planningMinute, validPhaseStarts } from './phaseClock';

const schedule: DaySchedule = { startHour: 6, endHour: 22, workDays: [1, 2, 3, 4, 5] };
assert.deepEqual(phaseWindows(schedule), [
  { id: 'morning', start: 360, end: 660 },
  { id: 'noon', start: 660, end: 960 },
  { id: 'evening', start: 960, end: 1200 },
  { id: 'night', start: 1200, end: 1320 },
]);
assert.equal(currentPhase(new Date(2026, 11, 30, 11), schedule), 'noon');
assert.equal(currentPhase(new Date(2026, 11, 30, 22), schedule), undefined);
assert.equal(phaseTitle(), 'Choose phase');
assert.equal(phaseTitle('night'), 'Night');
const overnight = { ...schedule, startHour: 9.5, endHour: 26.5, phaseStarts: [720, 1020, 1260] as [number, number, number] };
const early = new Date(2027, 0, 1, 2, 29);
assert.equal(planningDate(early, overnight), '2026-12-31');
assert.equal(planningMinute(early, overnight), 1589);
assert.equal(currentPhase(early, overnight), 'night');
assert.equal(planningDate(new Date(2027, 0, 1, 2, 30), overnight), '2027-01-01');
assert.equal(currentPhase(new Date(2027, 0, 1, 2, 30), overnight), undefined);
assert.equal(planningDate(new Date(2026, 11, 30, 3), schedule), '2026-12-30');
assert.ok(validPhaseStarts([660, 960, 1200], 6, 22));
for (const invalid of [null, [], [660, 660, 1200], [360, 960, 1200], [660, 960, 1320], [660.5, 960, 1200], [660, 960, Infinity]]) {
  assert.equal(validPhaseStarts(invalid, 6, 22), false);
}
const adapted = phaseWindows({ ...schedule, startHour: 13, endHour: 18 });
assert.equal(adapted[0].start, 780);
assert.equal(adapted[3].end, 1080);
assert.ok(adapted.every((window, index) => window.end > window.start && (!index || window.start === adapted[index - 1].end)));
console.log('phase clock tests passed');
