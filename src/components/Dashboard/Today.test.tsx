import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { QuickNote } from '../../types';
import { tasksDueToday } from '../../utils/taskPeriod';
import { calculateDayTimeRemaining, calculateTaskLoad } from '../../utils/timeBudget';
import { collectLooseEnds } from './focusPlan';
import { Today, type TodayProps } from './Today';

const now = new Date(2026, 11, 18, 21, 20);
const noop = () => {};
const note = (id: string, fields: Partial<QuickNote> = {}): QuickNote =>
  ({ id, text: id, isDone: false, createdAt: 1, deadline: '2026-12-18', ...fields });
function screen(all: QuickNote[], overrides: Partial<TodayProps> = {}) {
  const today = tasksDueToday(all, now);
  return renderToStaticMarkup(<Today all={all} today={today} plan={collectLooseEnds(all, now)}
    time={calculateDayTimeRemaining(now)} load={calculateTaskLoad(today)} clock="24h" now={now}
    selected={null} quiet={false} castle={false} resume={null}
    onAdd={noop} onToday={noop} onSchedule={noop} onSelect={noop} onOpen={noop} onEdit={noop}
    onComplete={noop} onFocus={noop} onResume={noop} onTasks={noop} onStep={noop} onIdea={noop}
    {...overrides}/>);
}

assert.match(screen([]), /Add to today/);
assert.equal(calculateDayTimeRemaining(new Date(2026, 11, 18, 6), 9, 17).totalMinutes, 480);
assert.equal(calculateDayTimeRemaining(new Date(2026, 11, 18, 18), 9, 17).totalMinutes, 0);
assert.match(screen([note('inbox', { deadline: undefined })]), /Set due today/);
assert.match(screen([note('previous', {deadline:'2026-12-17'})]), /Review deadline/);
assert.match(screen([note('filed', { isDone:true })]), /All done for today/);
const rewarded = screen([note('study', {durationMinutes: 95, priority: 'high'})], {castle: true});
assert.match(rewarded, /Estimated duration /);
assert.match(rewarded, /\u2248/);
assert.match(rewarded, /Estimated reward /);
assert.doesNotMatch(screen([note('study', {durationMinutes: 95})]), /Estimated reward/);
assert.match(screen([note('waiting', {isDone: true, pendingReflection: true})]), /Daily review pending/);
const items = [note('first', {deadline:'21:30'}), note('second', {subtasks:[
  {id:'a',text:'Old step',isDone:true}, {id:'b',text:'Open workbook',isDone:false}
]})];
const resume = {id:'second',cue:'Continue on sheet 3'};
const paused = screen(items, { resume });
assert.match(paused, /Continue on sheet 3/);
assert.match(paused, /Resume focus/);
assert.match(paused, /20m<\/strong> over budget/);
assert.match(paused, /Focus on first/);
const picked = screen(items, {resume,selected:'first'});
assert.doesNotMatch(picked, /Continue on sheet 3/);
assert.match(picked, /Focus on second/);
const quiet = screen(items, {resume, quiet:true});
assert.match(quiet, /Open workbook/);
assert.doesNotMatch(quiet, /Old step|Time budget|Focus on first|Dashboard view/);
assert.match(quiet, /Back to today/);
assert.match(screen([...items,note('third'),note('fourth'),note('fifth')]), /Show 1 more/);
console.log('Today states, queue, capacity, manual selection and return cues passed');
