import assert from 'node:assert/strict';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import { sanitizeAppData } from '../storage';
import { calculateDayTimeRemaining } from '../timeBudget';
import { defaultPeriodRange, getTaskPeriod, tasksInPeriod } from '../taskPeriod';
import type { QuickNote } from '../../types';
import { emptyPlan, type Context, type Phase } from './types';
import { capacity, distribute, rangeBudget, recommendPhase } from './rules';
import { phaseSummary } from './phases';
import { todayFlow } from './todayFlow';
import { todayQueue, applyPlan, sourceKey } from './session';
import { reviewDays, moveTask } from './board';
import { remainingMeetings, timeHorizon } from './horizon';

const date = '2026-12-30';
const task = (id: string, difficulty?: QuickNote['difficulty'], durationMinutes = 45): QuickNote =>
  ({ id, text: id, difficulty, durationMinutes, createdAt: 1, isDone: false });
const assignment = (taskId: string, phase?: Phase, order = 0) => ({ taskId, phase, order, date, locked: false });
const demanding = task('Research', 'demanding', 90);
const light = task('Email', 'light', 15);
const later = task('Lecture', 'moderate');
const anytime = task('Flexible');
const tasks = [demanding, light, later, anytime];
const schedule = { startHour: 6, endHour: 22, workDays: [3] };
const app = { ...DEFAULT_SEED_DATA, settings: { ...DEFAULT_SEED_DATA.settings, daySchedule: schedule }, quickNotes: tasks };
const ctx: Context = {
  now: new Date(date + 'T08:00:00'), data: app, protectedIds: [], excluded: [],
  plan: { ...emptyPlan(), allocations: [assignment('Research', 'morning'), assignment('Email','morning',1),
    assignment('Lecture', 'noon',2), assignment('Flexible',undefined,3)] },
};
const flow = (focus: string | null = null) => todayFlow(tasks, ctx.now, focus, undefined, { ctx, budget: capacity(ctx, date) });
assert.equal(flow().active, demanding);
ctx.data.energy = [{ date, phase: 'morning', value: 1 }];
assert.equal(flow().active, light);
assert.equal(flow().move?.task, demanding);
assert.equal(flow('Research').active, demanding);
// A low rating favors short, low-priority Light work. It never labels a short task as easy.
const low = { ...task('File receipt', 'light', 15), priority: 'low' as const };
const medium = { ...task('Check mail', 'light', 15), priority: 'medium' as const };
const pick = (options: QuickNote[], value: number) => {
  const context: Context = { ...ctx, plan: emptyPlan(), data: {
    ...app, quickNotes: options, energy: [{ date, phase: 'morning', value }],
  } };
  return todayFlow(options, ctx.now, null, undefined, { ctx: context, budget: capacity(context, date) }).active;
};
assert.equal(pick([medium, low], 1), low);
assert.equal(pick([medium, low], 3), medium);
assert.equal(pick([medium, { ...low, durationMinutes: 45 }], 2), medium);
assert.equal(pick([medium, { ...low, difficulty: undefined, durationMinutes: 5 }], 2), medium);
assert.equal(pick([task('Draft', 'demanding', 30), demanding], 5), demanding);
assert.equal(pick([{ ...medium, priority: 'urgent' }, low], 1)?.id, medium.id);
demanding.deadline = date + 'T09:30';
assert.equal(flow().active, demanding);
assert.equal(flow().move, undefined);
delete demanding.deadline;
later.deadline = date + 'T08:30';
assert.equal(flow().active, later);
assert.equal(flow('Email').active, light);
assert.equal(ctx.plan.allocations[2].phase, 'noon');
delete later.deadline;

// Traffic reduces Morning capacity, without rescheduling Noon or marking the task overdue.
const unchanged = JSON.stringify(ctx.plan);
ctx.now = new Date(date + 'T10:30:00');
const morning = flow().current!;
assert.equal(morning.planned - morning.available, 75);
assert.equal(timeHorizon(ctx,capacity(ctx,date),demanding).work?.openMinutes,30);
assert.equal(flow().move?.target, 'evening');
const report = { ...task('Due report', undefined, 300), deadline: date + 'T16:00' };
const reserved: Context = {
  ...ctx, data: { ...app, quickNotes: [demanding, report] },
  plan: { ...emptyPlan(), allocations: [assignment('Research', 'morning'), assignment('Due report')] },
};
const original = capacity(reserved, date);
assert.deepEqual(original.unscheduledIds, ['Research']);
assert.equal(recommendPhase(reserved, date, demanding, original), 'evening');
assert.equal(capacity(ctx, date).slots.find(s => s.taskId === 'Lecture')?.start, 660);
ctx.now = new Date(date + 'T11:00:00');
assert.equal(flow().active, later);
assert.deepEqual(flow().earlier, [demanding, light]);
light.deadline = date;
assert.equal(capacity(ctx, date).conflicts, 0);
light.deadline = date + 'T10:59';
assert.equal(flow().active, light);
assert.ok(flow().earlier.includes(light));
delete light.deadline;
assert.equal(JSON.stringify(ctx.plan), unchanged);
assert.equal(moveTask(ctx,'Lecture',date).allocations.find(a => a.taskId === 'Lecture')?.phase,'noon');
const changed = { ...ctx.plan, allocations: [assignment('Research','noon'), ...ctx.plan.allocations.slice(1)] };
assert.ok(reviewDays({ ...ctx, plan: changed }, ctx.plan).some(item => item.day === date));

// Suggestions can use stable energy history only for explicitly classified work.
ctx.now = new Date(date + 'T06:00:00');
ctx.plan = emptyPlan();
ctx.data.energy = [24,25,26,27,28].flatMap(day => [
  { date: '2026-12-' + day, phase: 'noon' as const, value: 1 },
  { date: '2026-12-' + day, phase: 'evening' as const, value: 5 },
]);
const suggest = (t: QuickNote) => recommendPhase(ctx,date,t,capacity(ctx,date));
assert.equal(suggest(demanding), 'evening');
assert.equal(suggest(light), 'noon');
assert.equal(suggest(anytime), 'morning');
assert.equal(distribute(ctx,[date],['Research']).allocations[0]?.phase, 'evening');
assert.equal(suggest({ ...demanding, deadline: date + 'T09:00' }), 'morning');
assert.equal(suggest({ ...demanding, deadline: date + 'T07:00' }), undefined);

// Preserve actual dates across midnight, including meetings and hard deadlines.
ctx.data.settings = { ...app.settings, daySchedule: { ...schedule, endHour: 26.5 } };
ctx.now = new Date('2026-12-31T00:30:00');
ctx.plan = { ...emptyPlan(), blocks: [
  { id:'call', date:'2026-12-31', title:'Call', start:60, end:90 },
], allocations: [assignment('Research','night')] };
light.deadline = '2026-12-31T01:00';
assert.equal(flow().date, date);
assert.equal(flow().current?.id, 'night');
assert.equal(remainingMeetings(ctx)[0]?.start, 1500);
assert.equal(capacity(ctx,date).available, 90);
const overnight = defaultPeriodRange('Today',ctx.now,26.5);
assert.equal(rangeBudget(ctx,overnight).available,90);
assert.equal(getTaskPeriod('Today',ctx.now,ctx.data.settings.daySchedule).availableMinutes,120);
assert.deepEqual(tasksInPeriod(tasks,'Today',ctx.now,overnight,26.5),[light]);
const january = new Date('2027-01-01T00:30:00');
assert.equal(defaultPeriodRange('Monthly',january,26.5).start.getMonth(),11);
assert.equal(phaseSummary(ctx,date,capacity(ctx,date))[3].available,90);
assert.equal(calculateDayTimeRemaining(ctx.now, 6, 26.5, [3]).totalMinutes,120);
assert.deepEqual(todayQueue(tasks,ctx.plan,ctx.now,ctx.data.settings.daySchedule), [demanding, light]);
assert.equal(suggest(light), undefined); // No room beside Research.
demanding.durationMinutes = 60;
assert.equal(suggest(light), 'night');
assert.equal(suggest({ ...light, deadline: date }), undefined);
const applied = applyPlan(ctx.data,{ plan:ctx.plan, source:sourceKey(ctx.data,ctx.now,[]), excluded:[] },ctx.now,[]);
const restored = sanitizeAppData(JSON.parse(JSON.stringify(applied)),false);
assert.equal(restored.planning?.allocations[0].phase,'night');
assert.equal(restored.planning?.history[0].allocations[0].phase,'night');
assert.equal(restored.settings.daySchedule.endHour,26.5);
assert.equal(restored.quickNotes[0].difficulty,'demanding');
assert.deepEqual(restored.energy,ctx.data.energy);
const invalid = sanitizeAppData({ ...applied, quickNotes:[{...demanding,difficulty:'guess'}],
  planning: { ...ctx.plan, allocations: [{ ...ctx.plan.allocations[0], phase: 'early' }] } },false);
assert.equal(invalid.quickNotes[0].difficulty,undefined);
assert.equal(invalid.planning?.allocations[0].phase,undefined);
console.log('Phase suggestions, flexible focus, delay, real deadlines, overnight meetings and storage passed.');
