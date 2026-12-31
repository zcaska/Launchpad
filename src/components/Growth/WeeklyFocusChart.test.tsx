import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatDateKey } from '../../utils/gamification';
import { WeeklyFocusChart } from './WeeklyFocusChart';

function renderWeek(records: { minutes: number; tasks: number; xp?: number }[]) {
  const today = new Date();
  const history = Object.fromEntries(records.map(({ minutes, tasks, xp = 0 }, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - records.length + index + 1);
    return [formatDateKey(date), {
      tasksCompleted: tasks,
      focusMinutes: minutes,
      xpEarned: xp,
      dailyGoalCompleted: false,
    }];
  }));
  const html = renderToStaticMarkup(<WeeklyFocusChart growthHistory={history} currentStreak={0} />);
  const points = html.match(/<polyline points="([^"]+)"/)?.[1];
  assert.ok(points);
  assert.equal((html.match(/<button/g) ?? []).length, 7);
  assert.match(html, /Work time per day/);
  assert.match(html, /older records may include estimates/);
  return { html, heights: points.split(' ').map(point => Number(point.split(',')[1])) };
}

assert.deepEqual(renderWeek([]).heights, Array(7).fill(100), 'Empty weeks stay at zero');
const time = renderWeek([{ minutes: 240, tasks: 1 }, { minutes: 60, tasks: 10 }, { minutes: 60, tasks: 0 }, { minutes: 30, tasks: 5 }]);
assert.deepEqual(time.heights, [100, 100, 100, 0, 75, 75, 87.5],
  'Work time determines height regardless of task count, including time without completed tasks');
assert.doesNotMatch(time.html, />0.5h</, 'Duration no longer crowds the point marker');
assert.match(time.html, /30m work, 5 tasks completed, 0 XP/);
const xp = renderWeek([{ minutes: 95, tasks: 1, xp: 175 }, { minutes: 95, tasks: 1, xp: 250 }]);
assert.equal(xp.heights.at(-2), xp.heights.at(-1), 'Equal work time sets equal marker heights');
const markers = xp.html.match(/<button[^]*?<\/button>/g) ?? [];
assert.match(markers.at(-2) ?? '', /1h 35m work, 1 task completed, 175 XP.*bg-teal-600/);
assert.match(markers.at(-1) ?? '', /1h 35m work, 1 task completed, 250 XP.*bg-emerald-800/);
assert.deepEqual(renderWeek([{ minutes: 900, tasks: 9 }, ...Array(7).fill({ minutes: 60, tasks: 1 })]).heights, Array(7).fill(0),
  'Earlier records do not affect the trailing seven days');
console.log('Weekly work-time chart scale, XP-filled markers, task-independent heights and accessible labels passed');
