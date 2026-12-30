import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { QuickNote } from '../../types';
import { tasksDueToday } from '../../utils/taskPeriod';
import { calculateDayTimeRemaining, calculateTaskLoad } from '../../utils/timeBudget';
import { collectLooseEnds } from './focusPlan';
import { Today, type TodayProps } from './Today';
import { DayStrip, stripRange } from '../Plan/DayStrip';
import { clockRange } from '../Plan/format';

const now = new Date(2026, 11, 18, 21, 20);
const noop = () => {};
const note = (id: string, fields: Partial<QuickNote> = {}): QuickNote =>
  ({ id, text: id, isDone: false, createdAt: 1, deadline: '2026-12-18', ...fields });
function screen(all: QuickNote[], overrides: Partial<TodayProps> = {}) {
  const today = tasksDueToday(all, now);
  return renderToStaticMarkup(<Today all={all} today={today} plan={collectLooseEnds(all, now)}
    time={calculateDayTimeRemaining(now)} load={calculateTaskLoad(today)} clock="24h" now={now}
    selected={null} quiet={false} castle={false} resume={null}
    onAdd={noop} onToday={noop} onSelect={noop} onOpen={noop} onEdit={noop}
    onComplete={noop} onFocus={noop} onResume={noop} onTasks={noop} onStep={noop} onIdea={noop}
    {...overrides}/>);
}

assert.match(screen([]), /Add to today/);
assert.doesNotMatch(screen([]), /of 0 done/);
assert.equal(clockRange(600, 660, '12h'), '10:00–11:00 AM');
assert.equal(clockRange(690, 720, '12h'), '11:30 AM–12:00 PM');
assert.equal(clockRange(1350, 1440, '24h'), '22:30–24:00');
const range = stripRange({startHour:9,endHour:17}, [{start:480, end:525}, {start:1020, end:1080}]);
assert.deepEqual([range.start, range.end, range.position(780)], [480,1080,50]);
assert.deepEqual([range.position(0),range.position(1440)], [0,100]);
const strip = renderToStaticMarkup(<DayStrip format="24h" schedule={{startHour:9,endHour:17}}
  budget={{windows:[{start:600,end:720}],slots:[{start:600,end:630,taskId:'review'}]}}
  events={[{id:'a', date:'2026-12-18', title:'Client call', start:720,end:810}]}
  now={new Date(2026,11,18,10)} />);
assert.match(strip, /Client call 12:00–13:30/);
assert.match(strip, /Available 10:00–12:00/);
assert.doesNotMatch(strip, /ds-work|Planned/);
assert.match(strip, /class="ds-now" style="left:12.5%"/);
assert.equal(calculateDayTimeRemaining(new Date(2026, 11, 18, 6), 9, 17).totalMinutes, 480);
assert.equal(calculateDayTimeRemaining(new Date(2026, 11, 18, 18), 9, 17).totalMinutes, 0);
const undatedOnly = screen([note('inbox', { deadline: undefined })]);
assert.match(undatedOnly, /Add to today/);
assert.doesNotMatch(undatedOnly, /inbox|Undated|Set due today/i);
assert.match(screen([note('previous', {deadline:'2026-12-17'})]), /Review deadline/);
assert.match(screen([note('filed', { isDone:true })]), /All done for today/);
assert.doesNotMatch(screen([note('filed', { isDone:true })]), /1 of 1 done/);
assert.doesNotMatch(screen([note('filed', { isDone:true }), note('writing')]), /1 of 2 done/);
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
assert.doesNotMatch(quiet, /Old step|Time budget|Focus on first|Dashboard view|lp-progress/);
assert.match(quiet, /Back to today/);
assert.match(screen([...items,note('third'),note('fourth'),note('fifth')]), /Show 1 more/);
console.log('Today states, queue, capacity, manual selection and return cues passed');
