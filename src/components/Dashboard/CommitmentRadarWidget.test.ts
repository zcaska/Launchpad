import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CommitmentRadarWidget,
  CommitmentRadarWidgetProps,
  formatTaskCountdown,
  PRIORITY_RING_COLOR_MAP,
  radarOrbitMarkers,
  TIER_PRESENTATION_MAP,
} from './CommitmentRadarWidget';
import { QuickNote } from '../../types';
import {
  projectTasksToRadarCoordinates,
  RADAR_VIEWBOX,
  RADAR_RINGS,
  URGENCY_COLOR_MAP,
  calculateTaskUrgency,
} from '../../utils/taskUrgency';

let failures = 0;

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ Assertion FAILED: ${message}`);
    failures++;
  } else {
    console.log(`✅ ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    console.error(`❌ Assertion FAILED: ${message} (expected ${expected}, got ${actual})`);
    failures++;
  } else {
    console.log(`✅ ${message}`);
  }
}

console.log('=== Running CommitmentRadarWidget.test.ts ===\n');

// 1. Verify Component Definition
assert(typeof CommitmentRadarWidget === 'function' || typeof CommitmentRadarWidget === 'object', 'CommitmentRadarWidget component is exported as a React FC');

// 2. Mock Data Matching Image 1 from docs/Design-Proposal/LaunchPad Productivity Dashboard.png
const refDate = new Date('2026-10-13T16:25:00.000Z');

const mockTasksImage1: QuickNote[] = [
  // 1. "AI Summit" - Due in ~5h 35m
  {
    id: 'task-ai-summit',
    text: 'AI Summit',
    isDone: false,
    createdAt: Date.now() - 3600000,
    deadline: '2026-10-13T22:00:00.000Z', // +5h 35m
    priority: 'high',
  },
  // 2. "Economics Essay" - Due in 2 days
  {
    id: 'task-economics-essay',
    text: 'Economics Essay',
    isDone: false,
    createdAt: Date.now() - 3600000,
    deadline: '2026-10-15T16:25:00.000Z', // +2 days
    priority: 'medium',
  },
  // 3. "Excel Test" - Due in 4 days
  {
    id: 'task-excel-test',
    text: 'Excel Test',
    isDone: false,
    createdAt: Date.now() - 3600000,
    deadline: '2026-10-17T16:25:00.000Z', // +4 days
    priority: 'medium',
  },
  // 4. "DSC Interview" - Due in 6 days
  {
    id: 'task-dsc-interview',
    text: 'DSC Interview',
    isDone: false,
    createdAt: Date.now() - 3600000,
    deadline: '2026-10-19T16:25:00.000Z', // +6 days
    priority: 'urgent',
  },
  // 5. "Spanish Practice" - Due in 1 week (7 days)
  {
    id: 'task-spanish-practice',
    text: 'Spanish Practice',
    isDone: false,
    createdAt: Date.now() - 3600000,
    deadline: '2026-10-20T16:25:00.000Z', // +7 days -> 1 week
    priority: 'low',
  },
  // 6. No deadline task
  {
    id: 'task-open-horizon',
    text: 'Read Book',
    isDone: false,
    createdAt: Date.now() - 3600000,
  },
];

// 3. Test Direct calculateTaskUrgency Usage
console.log('--- Direct calculateTaskUrgency Verification ---');
const urgencyInfo = calculateTaskUrgency(mockTasksImage1[0].deadline, refDate);
assertEqual(urgencyInfo.tier, 'due_soon', 'AI Summit calculates to tier "due_soon"');
assert(urgencyInfo.diffHours !== null && urgencyInfo.diffHours < 24, 'AI Summit diffHours is < 24h');

// 4. Test Countdown Formatting matching Image 1
console.log('--- Countdown Formatting Verification ---');
const countdownAi = formatTaskCountdown(mockTasksImage1[0], refDate);
assertEqual(countdownAi, '5h 35m left', 'AI Summit countdown matches "5h 35m left"');

const countdownEcon = formatTaskCountdown(mockTasksImage1[1], refDate);
assertEqual(countdownEcon, '2d left', 'Economics Essay countdown matches "2d left"');

const countdownExcel = formatTaskCountdown(mockTasksImage1[2], refDate);
assertEqual(countdownExcel, '4d left', 'Excel Test countdown matches "4d left"');

const countdownDsc = formatTaskCountdown(mockTasksImage1[3], refDate);
assertEqual(countdownDsc, '6d left', 'DSC Interview countdown matches "6d left"');

const countdownSpanish = formatTaskCountdown(mockTasksImage1[4], refDate);
assertEqual(countdownSpanish, '1w left', 'Spanish Practice countdown matches "1w left"');

const countdownNoDeadline = formatTaskCountdown(mockTasksImage1[5], refDate);
assertEqual(countdownNoDeadline, 'No deadline', 'Open Horizon task countdown returns "No deadline"');

const countdown2d12h = formatTaskCountdown({
  id: 'task-2d12h',
  text: 'Research Draft',
  isDone: false,
  createdAt: refDate.getTime(),
  deadline: new Date(refDate.getTime() + (2 * 1440 + 12 * 60 + 36) * 60000).toISOString(),
}, refDate);
assertEqual(countdown2d12h, '2d 12h left', 'Task in 2d 12h 36m matches "2d 12h left"');

const countdown4mo12d = formatTaskCountdown({
  id: 'task-4mo12d',
  text: 'Long Term Goal',
  isDone: false,
  createdAt: refDate.getTime(),
  deadline: new Date(refDate.getTime() + (4 * 43200 + 12 * 1440) * 60000).toISOString(),
}, refDate);
assertEqual(countdown4mo12d, '4mo 12d left', 'Task in 4 months 12 days matches "4mo 12d left"');

// 5. Test Coordinate Projection via projectTasksToRadarCoordinates
console.log('--- Coordinate Projection Verification ---');
const projected = projectTasksToRadarCoordinates(mockTasksImage1, {
  viewBox: RADAR_VIEWBOX,
  referenceDate: refDate,
});

assertEqual(projected.length, 6, 'All 6 pending tasks are projected');
assertEqual(RADAR_VIEWBOX.width, 500, 'RADAR_VIEWBOX width is 500');
assertEqual(RADAR_VIEWBOX.height, 400, 'RADAR_VIEWBOX height is 400');
assertEqual(RADAR_VIEWBOX.centerX, 250, 'RADAR_VIEWBOX centerX is 250');
assertEqual(RADAR_VIEWBOX.centerY, 200, 'RADAR_VIEWBOX centerY is 200');
assert(RADAR_RINGS.length >= 5, 'RADAR_RINGS has at least 5 rings');

projected.forEach((node) => {
  assert(node.x >= 0 && node.x <= 500, `Node ${node.task.text} x (${node.x}) is within SVG width [0, 500]`);
  assert(node.y >= 0 && node.y <= 400, `Node ${node.task.text} y (${node.y}) is within SVG height [0, 400]`);
  assert(node.nodeSize > 0, `Node ${node.task.text} has positive nodeSize`);
});

// 6. Test Urgency Token Maps
console.log('--- Urgency Token Verification ---');
assert(URGENCY_COLOR_MAP.overdue.radarPoint !== undefined, 'URGENCY_COLOR_MAP has overdue color');
assert(URGENCY_COLOR_MAP.due_soon.radarPoint !== undefined, 'URGENCY_COLOR_MAP has due_soon color');
const deadlineTiers = ['overdue', 'due_soon', 'upcoming', 'later', 'long_term', 'no_deadline'] as const;
for (const tier of deadlineTiers) {
  assertEqual(TIER_PRESENTATION_MAP[tier].deadlineColor, URGENCY_COLOR_MAP[tier].radarPoint, `${tier} fill encodes its deadline urgency`);
}
assertEqual(new Set(deadlineTiers.map((tier) => TIER_PRESENTATION_MAP[tier].deadlineColor)).size, 6, 'Each deadline tier has a distinct dot fill');
assertEqual(PRIORITY_RING_COLOR_MAP.urgent, '#dc2626', 'Urgent priority dot uses crimson red fill');
assertEqual(PRIORITY_RING_COLOR_MAP.high, '#f97316', 'High priority dot uses orange fill');
assertEqual(PRIORITY_RING_COLOR_MAP.medium, '#fbbf24', 'Medium priority dot uses amber fill');
assertEqual(PRIORITY_RING_COLOR_MAP.low, '#38bdf8', 'Low priority dot uses sky fill');

// 7. Test Props Interface Conformance
console.log('--- Props Interface Conformance ---');
const validProps: CommitmentRadarWidgetProps = {
  tasks: mockTasksImage1,
  onSelectTask: (_id: string) => {},
  onOpenTasks: () => {},
  className: 'custom-radar-class',
};

assert(validProps.tasks.length === 6, 'Accepts tasks array');
assert(typeof validProps.onSelectTask === 'function', 'Accepts onSelectTask callback');
assert(typeof validProps.onOpenTasks === 'function', 'Accepts onOpenTasks callback');

// 8. Test Task Hover Detail Invariants (Full Title, Description, Links)
console.log('--- Task Hover Detail Fields Verification ---');
const richTask: QuickNote = {
  id: 'task-rich-preview',
  text: 'Prepare questions for tomorrow’s office hours / team sync',
  description: 'Deep dive into caching strategies and distributed token refresh mechanism',
  isDone: false,
  createdAt: Date.now() - 3600000,
  priority: 'high',
  deadline: '11:00',
  attachedUrls: [
    {
      id: 'url-1',
      title: 'Team Sync Agenda Doc',
      url: 'https://docs.google.com/document/d/agenda-office-hours',
    },
  ],
  subtasks: [
    { id: 'sub-1', text: 'PR #12 review', isDone: true },
    { id: 'sub-2', text: 'Architecture notes', isDone: false },
  ],
};

assert(richTask.text.length > 20, 'Task has full multi-word title exceeding truncation length');
assertEqual(richTask.text, 'Prepare questions for tomorrow’s office hours / team sync', 'Full title is preserved');
assert(richTask.description !== undefined && richTask.description.length > 0, 'Task description is defined');
assert(richTask.attachedUrls !== undefined && richTask.attachedUrls.length === 1, 'Task attached links defined');
assertEqual(richTask.attachedUrls![0].title, 'Team Sync Agenda Doc', 'Link title preserved');
assertEqual(richTask.attachedUrls![0].url, 'https://docs.google.com/document/d/agenda-office-hours', 'Link URL preserved');
assert(richTask.subtasks !== undefined && richTask.subtasks.length === 2, 'Task subtasks defined');

// 9. Render due-today tasks and count the clock deadline parses.
const renderDate = new Date(2026, 9, 13, 12);
const renderTasks: QuickNote[] = Array.from({ length: 12 }, (_, index) => ({
  id: `render-task-${index}`,
  text: `Render task ${index + 1}`,
  isDone: false,
  createdAt: renderDate.getTime(),
  deadline: '12:30',
}));
const RealDate = Date;
const denseTasks = Array.from({ length: 128 }, (_, index) => ({
  ...renderTasks[0], id: `dense-${index}`, deadline: index % 2 ? '11:45' : '12:30',
}));
const markers = radarOrbitMarkers(projectTasksToRadarCoordinates(denseTasks, { referenceDate: renderDate }));
assert(markers.every((marker, index) => markers.slice(index + 1).every((other) =>
  Math.hypot(marker.x - other.x, marker.y - other.y) > 14 * (marker.scale + other.scale),
)), 'Dense markers have space between their outlines throughout the shared rotation');
const setHours = RealDate.prototype.setHours;
let deadlineParses = 0;
let markup: string;

try {
  globalThis.Date = new Proxy(RealDate, {
    construct(target, args) {
      return args.length === 0 ? new target(renderDate.getTime()) : Reflect.construct(target, args);
    },
  });
  RealDate.prototype.setHours = function (this: Date, ...args: Parameters<Date['setHours']>) {
    if (args[0] === 12 && args[1] === 30) deadlineParses++;
    return setHours.apply(this, args);
  };
  markup = renderToStaticMarkup(createElement(CommitmentRadarWidget, { ...validProps, tasks: renderTasks }));
  RealDate.prototype.setHours = setHours;
  const empty = renderToStaticMarkup(createElement(CommitmentRadarWidget, { ...validProps, tasks: [] }));
  assert(empty.includes('class="radar-orbit"') && !empty.includes('radar-orbit-marker'), 'Empty periods keep the radar without fabricated markers');
  for (const [todayBufferMinutes, expected] of [[-30, '30m over budget'], [0, 'On track']] as const) {
    const status = renderToStaticMarkup(createElement(CommitmentRadarWidget, {
      ...validProps, tasks: renderTasks.slice(0, 1), todayBufferMinutes,
    }));
    assert(status.includes(expected), `Single task with ${todayBufferMinutes}m left shows ${expected}`);
    assert(status.includes('radar-orbit-marker') && !status.includes('radar-node-label'), 'Single tasks render a marker without a callout box');
  }

  // 10. Longer Radar periods compare against the matching period budget.
  // renderDate is Tuesday 2026-10-13 12:00. With a Mon/Tue short workweek (9..17), 5h (300m) remain in the week.
  const shortWeekSchedule = { startHour: 9, endHour: 17, workDays: [1, 2] };
  const largeWeeklyTask: QuickNote = {
    id: 'weekly-large',
    text: 'Large weekly deliverable',
    isDone: false,
    createdAt: renderDate.getTime(),
    deadline: '2026-10-16T16:00:00',
    durationMinutes: 480,
  };
  const weeklyOverBudget = renderToStaticMarkup(createElement(CommitmentRadarWidget, {
    ...validProps,
    tasks: [largeWeeklyTask],
    initialPeriod: 'Weekly',
    schedule: shortWeekSchedule,
  }));
  assert(weeklyOverBudget.includes('3h over budget'), 'Weekly period flags a single large task exceeding a short workweek budget');
  assert(!weeklyOverBudget.includes('On track'), 'Weekly period does not claim On track when over budget');

  const smallWeeklyTask: QuickNote = {
    ...largeWeeklyTask,
    id: 'weekly-small',
    durationMinutes: 120,
  };
  const weeklyOnTrack = renderToStaticMarkup(createElement(CommitmentRadarWidget, {
    ...validProps,
    tasks: [smallWeeklyTask],
    initialPeriod: 'Weekly',
    schedule: shortWeekSchedule,
  }));
  assert(weeklyOnTrack.includes('On track'), 'Weekly period shows On track when within the short workweek budget');

  // Remaining October days in Mon/Tue workweek from Tue Oct 13 12:00: Oct 13 (5h) + Oct 19,20,26,27 (4 * 8h = 32h) = 37h (2220m).
  const hugeMonthlyTask: QuickNote = {
    id: 'monthly-huge',
    text: 'Huge monthly deliverable',
    isDone: false,
    createdAt: renderDate.getTime(),
    deadline: '2026-10-28T16:00:00',
    durationMinutes: 2400,
  };
  const monthlyOverBudget = renderToStaticMarkup(createElement(CommitmentRadarWidget, {
    ...validProps,
    tasks: [hugeMonthlyTask],
    initialPeriod: 'Monthly',
    schedule: shortWeekSchedule,
  }));
  assert(monthlyOverBudget.includes('3h over budget'), 'Monthly period flags a single large task exceeding remaining monthly budget');

  const allTimeStatus = renderToStaticMarkup(createElement(CommitmentRadarWidget, {
    ...validProps,
    tasks: [hugeMonthlyTask],
    initialPeriod: 'All time',
    schedule: shortWeekSchedule,
  }));
  assert(allTimeStatus.includes('On track'), 'All time does not inherit a fixed period budget warning');
} finally {
  RealDate.prototype.setHours = setHours;
  globalThis.Date = RealDate;
}

for (const task of renderTasks) {
  assert(markup.includes(`aria-label="${task.text}: 30m left; Due within 24 hours deadline; medium priority"`), `Radar announces deadline and priority for ${task.text}`);
}
assert(markup.includes('>30m left</span>'), 'Mobile summary shows the countdown');
assert(!markup.includes('radar-node-label'), 'The radar renders without callout boxes when many tasks are plotted');
assert(markup.includes('12 tasks due within 24 hours.'), 'Status reports all 12 due-soon tasks');
assert(/>Critical<\/div><div[^>]*>12<span[^>]*>[^]*?tasks<\/span>/.test(markup), 'Timeline shows the critical tier total');
assert(deadlineParses <= 24, `Radar parses 12 deadlines at most 24 times (observed ${deadlineParses})`);

console.log('\n=======================================');
if (failures === 0) {
  console.log('🎉 ALL COMMITMENT RADAR WIDGET TESTS PASSED! (0 failures)\n');
  process.exit(0);
} else {
  console.error(`💥 ${failures} TEST(S) FAILED!\n`);
  process.exit(1);
}
