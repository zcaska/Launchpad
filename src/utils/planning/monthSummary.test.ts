import assert from 'node:assert/strict';
import { monthSummary } from './monthSummary';
import { emptyPlan, type Capacity, type Context } from './types';
import type { AppData, QuickNote } from '../../types';

const task = (id: string, extra: Partial<QuickNote>): QuickNote => ({ id, text: id, createdAt: 1, isDone: false, ...extra });
const ctx: Context = {
  now: new Date('2026-12-30T15:00:00'), excluded: [], protectedIds: [],
  data: { settings: { daySchedule: { startHour: 6, endHour: 22, workDays: [1, 2, 3, 4, 5] } }, quickNotes: [
    task('done', { isDone: true, completedOn: '2026-12-01', actualMinutes: 90, durationMinutes: 200, timeSpentSeconds: 3600 }),
    task('unknown', { isDone: true, completedOn: '2026-12-30', durationMinutes: 200 }),
    task('old', { isDone: true, completedOn: '2026-11-30', actualMinutes: 120 }),
    task('future', { isDone: true, completedOn: '2026-12-31', actualMinutes: 120 }),
    task('overdue', { durationMinutes: 120, partialMinutes: 30, deadline: '2026-12-01' }),
    task('assigned', { durationMinutes: 60, deadline: '2026-12-31' }),
    task('outside', { durationMinutes: 80, deadline: '2027-01-01' }),
  ] } as AppData,
  plan: { ...emptyPlan(), allocations: [{ taskId: 'assigned', date: '2026-12-31', order: 0, locked: false }] },
};
const days = ['2026-12-01', '2026-12-30', '2026-12-31'].map(day => ({ day, c: { available: 100 } as Capacity }));
assert.deepEqual(monthSummary(ctx, days), { completedTasks: 2, actual: 90, missingActual: 1, pending: 150, available: 200 });
ctx.now = new Date('2027-01-01T12:00:00');
assert.equal(monthSummary(ctx, days).available, 0);
console.log('Monthly completion records, unknown time, overdue workload and remaining capacity passed.');
