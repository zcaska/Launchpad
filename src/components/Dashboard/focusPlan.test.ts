import assert from 'node:assert/strict';
import type { QuickNote } from '../../types';
import { orderFocusTasks } from '../../utils/taskUrgency';
import { collectLooseEnds } from './focusPlan';
import { tasksDueToday } from '../../utils/taskPeriod';

const now = new Date(2026, 11, 18, 12);
const note = (id: string, fields: Partial<QuickNote> = {}): QuickNote =>
  ({ id, text: id, isDone: false, createdAt: 1, ...fields });
const notes = [
  note('later', { deadline: '2026-12-19' }),
  note('today', { deadline: '2026-12-18', priority: 'high', durationMinutes: 40 }),
  note('brief', { deadline: '2026-12-18T23:59', priority: 'high', durationMinutes: 10 }),
  note('urgent', { deadline: '2026-12-18', priority: 'urgent' }),
  note('next', { deadline: '13:00', priority: 'low' }),
  note('past', { deadline: '11:45' }),
  note('old', { deadline: '2026-12-17' }),
  note('done', { isDone: true, deadline: '2026-12-18' }),
  note('inbox', { createdAt: 8 }), note('bad', { deadline: '2026-02-30' }),
];
assert.deepEqual(collectLooseEnds(notes, now), { overdue: 1, undated: 2, candidate: notes[6] });
assert.equal(collectLooseEnds(notes.slice(7), now).candidate?.id, 'inbox');
assert.equal(collectLooseEnds([note('finished', { isDone: true })], now).candidate, undefined);
const today = tasksDueToday(notes, now);
for (const items of [today, [...today].reverse()]) {
  assert.deepEqual(orderFocusTasks(items, now).map(t => t.id), ['past', 'next', 'urgent', 'brief', 'today']);
}
assert.equal(collectLooseEnds(notes, new Date(2026, 11, 19)).overdue, 4);
console.log('Focus ordering and day boundaries passed');
