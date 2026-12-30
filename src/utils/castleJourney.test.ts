import assert from 'node:assert/strict';
import { DEFAULT_SEED_DATA } from '../data/seedData';
import type { AppData, QuickNote } from '../types';
import { activateEconomy, balanceCents, commitTask, settlePastDays, useExemption } from './castleEconomy';
import { REFLECTION_MIN_WORDS, REFLECTION_QUESTION_COUNT, applyCompletedTaskReflection } from './taskReflection';
import { sanitizeAppData } from './storage';

const day = '2026-11-10';
const startedAt = new Date(2026, 10, 10, 12);
const questions = Array.from({ length: REFLECTION_QUESTION_COUNT }, (_, index) => `Question ${index + 1}`);
const answers = questions.map(() => Array(REFLECTION_MIN_WORDS).fill('work').join(' '));
const completed: QuickNote = { id: 'done', text: 'Finished', createdAt: 0, isDone: true, pendingReflection: true, priority: 'low', durationMinutes: 60, actualMinutes: 60 };
const missed: QuickNote = { id: 'missed', text: 'Unfinished', createdAt: 0, isDone: false };
let economy = activateEconomy(5000, day);
economy = commitTask(economy, { id: 'done', title: 'Finished', date: day, estimatedValueCents: 1000 });
economy = commitTask(economy, { id: 'missed', title: 'Unfinished', date: day, estimatedValueCents: 2000 });
let data: AppData = { ...DEFAULT_SEED_DATA, castleEconomy: economy, quickNotes: [completed, missed] };
const earlyReview = applyCompletedTaskReflection(data, startedAt, startedAt, questions, answers, [completed]);
assert.equal(earlyReview, data, 'required daily review cannot release rewards while today’s commitment remains unfinished');
assert.equal(balanceCents(earlyReview.castleEconomy!), 0);
const nextDay = new Date(2026, 10, 11, 9);
data = applyCompletedTaskReflection(data, nextDay, nextDay, questions, answers, [completed]);
assert.equal(balanceCents(data.castleEconomy!), 1000, 'the next eligible daily review can recover finished prior-day work before settlement');
assert.deepEqual(data.quickNotes.map(task => task.id), ['missed'], 'unfinished work survives reflection');
data = { ...data, castleEconomy: settlePastDays(data.castleEconomy!, '2026-11-11') };
assert.equal(balanceCents(data.castleEconomy!), -5000, '$10 earned, $40 shortfall and $20 missed commitment');
const restored = sanitizeAppData(JSON.parse(JSON.stringify(data)), false);
assert.equal(balanceCents(restored.castleEconomy!), -5000, 'the balance survives storage restore');
assert.equal(restored.reflections?.length, 1);
const excused = settlePastDays(useExemption(economy, day, day), '2026-11-11');
assert.equal(balanceCents(excused), 0, 'an exempt day waives goal and commitment penalties');
console.log('Castle required-review deferral, prior-day recovery, settlement and restore journey passed.');

// Shorter new reviews must not truncate previously recorded five-answer reviews.
const historicalQuestions = Array.from({ length: 5 }, (_, index) => `Legacy question ${index + 1}`);
const historicalAnswers = historicalQuestions.map(() => Array(150).fill('legacy').join(' '));
const historical = { date: day, questions: historicalQuestions, answers: historicalAnswers, taskTitles: ['Earlier work'] };
const historicalRestore = sanitizeAppData(JSON.parse(JSON.stringify({ ...data, reflections: [historical] })), false);
assert.deepEqual(historicalRestore.reflections, [historical], 'existing five-answer records survive restore unchanged');
