import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PrimaryFocusCard, PrimaryFocusCardProps } from './PrimaryFocusCard';
import { QuickNote, Subtask } from '../../types';
import { calculateTaskUrgency, computeSubtaskContainerState, orderFocusTasks } from '../../utils/taskUrgency';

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

console.log('=== Running PrimaryFocusCard.test.ts ===\n');

// 1. Verify Component Definition
assert(typeof PrimaryFocusCard === 'function' || typeof PrimaryFocusCard === 'object', 'PrimaryFocusCard component is exported as a React FC');

// 2. Mock Data for Image 1
const mockSubtasks: Subtask[] = [
  {
    id: 'sub-1',
    text: 'Prepare keynote material\nCreate draft slides and key talking points',
    isDone: false,
  },
  {
    id: 'sub-2',
    text: 'Review meeting details\nCheck agenda, audience profile and venue info',
    isDone: false,
  },
  {
    id: 'sub-3',
    text: 'Rehearse presentation timing',
    isDone: false,
  },
  {
    id: 'sub-4',
    text: 'Coordinate with conference AV team',
    isDone: false,
  },
  {
    id: 'sub-5',
    text: 'Prepare live demo fallback video',
    isDone: false,
  },
  {
    id: 'sub-6',
    text: 'Print attendee summary sheets',
    isDone: false,
  },
  {
    id: 'sub-7',
    text: 'Send confirmation email to organizers',
    isDone: false,
  },
];

const mockTask: QuickNote = {
  id: 'task-ai-summit',
  text: 'AI Summit Conference',
  description: 'AI summit meeting at Pune – Hall A keynote',
  isDone: false,
  createdAt: Date.now() - 3600000,
  durationMinutes: 120,
  deadline: '22:00', // Due today at 10:00 PM
  priority: 'high',
  subtasks: mockSubtasks,
};

// 3. Test computeSubtaskContainerState with Image 1 properties
console.log('--- Subtask Container State Verification ---');
const collapsedState = computeSubtaskContainerState(mockSubtasks, false, 2);
assertEqual(collapsedState.totalCount, 7, 'Total subtasks is 7');
assertEqual(collapsedState.completedCount, 0, 'Completed subtasks is 0');
assertEqual(collapsedState.visibleSubtasks.length, 2, 'Default visible subtasks count is exactly 2');
assertEqual(collapsedState.canExpand, true, 'canExpand is true when subtasks > 2');
assertEqual(collapsedState.hiddenCount, 5, 'Hidden subtasks count is 5 (7 - 2)');

const expandedState = computeSubtaskContainerState(mockSubtasks, true, 2);
assertEqual(expandedState.visibleSubtasks.length, 7, 'Expanded visible subtasks count is 7');
assertEqual(expandedState.hiddenCount, 0, 'Hidden subtasks count is 0 when expanded');

// 4. Test calculateTaskUrgency Integration
console.log('--- Task Urgency Integration ---');
const urgencyInfo = calculateTaskUrgency(mockTask.deadline);
assert(urgencyInfo.tier !== undefined, 'Urgency tier is defined');
assert(urgencyInfo.badgeText !== undefined, 'Urgency badgeText is defined');

// 5. Test Props interface conformance
console.log('--- Props Interface Conformance ---');
const propsTest: PrimaryFocusCardProps = {
  tasks: [mockTask],
  selectedTaskId: mockTask.id,
  onSelectTask: (_id: string) => {},
  onCompleteTask: (_task: QuickNote) => {},
  onToggleSubtask: (_taskId: string, _subtaskId: string) => {},
  onOpenTaskEdit: (_task: QuickNote) => {},
  clockFormat: '12h',
  className: 'custom-test-class',
};
assert(propsTest.tasks.length === 1, 'Accepts tasks array prop');
assert(propsTest.clockFormat === '12h', 'Accepts clockFormat 12h or 24h prop');

// 6. Test Active Task Selection and Completed Task Exclusion
console.log('--- Active Task Selection & Completed Exclusion ---');
function resolveActiveTask(tasks: QuickNote[], selectedTaskId?: string | null): QuickNote | null {
  if (selectedTaskId) {
    const matched = tasks.find((t) => t.id === selectedTaskId);
    if (matched && !matched.isDone) return matched;
  }
  return orderFocusTasks(tasks, new Date())[0] ?? null;
}

const pendingTaskA: QuickNote = {
  id: 'task-a',
  text: 'Task A (Low urgency)',
  isDone: false,
  createdAt: Date.now(),
  deadline: '2099-12-31 18:00', // Far future (low urgency)
};

const pendingTaskB: QuickNote = {
  id: 'task-b',
  text: 'Task B (High urgency)',
  isDone: false,
  createdAt: Date.now(),
  deadline: '2020-01-01 18:00', // Past (overdue - highest urgency)
};

const testQueue = [pendingTaskA, pendingTaskB];

// 6.1 Highest urgency pending task chosen by default
const defaultPick = resolveActiveTask(testQueue, null);
assertEqual(defaultPick?.id, 'task-b', 'Highest urgency pending task (Task B) selected by default');

// 6.2 Explicitly selected task chosen if pending
const explicitPick = resolveActiveTask(testQueue, 'task-a');
assertEqual(explicitPick?.id, 'task-a', 'Explicitly selected pending task (Task A) is selected');

// 6.3 If selected task is marked complete in All Tasks, falls back to remaining pending task
const queueWithADone = testQueue.map((t) => (t.id === 'task-a' ? { ...t, isDone: true } : t));
const afterACompleted = resolveActiveTask(queueWithADone, 'task-a');
assertEqual(afterACompleted?.id, 'task-b', 'Completed selected task is ignored, falls back to pending Task B');

// 6.4 If all tasks completed, active task resolves to null (Clear Runway empty state)
const allCompletedQueue = testQueue.map((t) => ({ ...t, isDone: true }));
const afterAllCompleted = resolveActiveTask(allCompletedQueue, 'task-b');
assertEqual(afterAllCompleted, null, 'Resolves to null (Clear Runway) when all tasks are complete');

const quietMarkup = renderToStaticMarkup(createElement(PrimaryFocusCard, {
  tasks: [pendingTaskB, { ...mockTask, subtasks: mockSubtasks.map((step, i) => ({ ...step, isDone: i === 0 })) }],
  selectedTaskId: mockTask.id,
  quiet: true,
  clockFormat: '24h',
}));
assert(quietMarkup.includes('Review meeting details') && quietMarkup.includes('Finish step'), 'Quiet mode presents the selected task’s first unfinished step');
assert(!quietMarkup.includes('Prepare keynote') && !quietMarkup.includes('Rehearse presentation') && !quietMarkup.includes('Next task'), 'Quiet mode omits adjacent steps and task switching');

const focusMarkup = renderToStaticMarkup(createElement(PrimaryFocusCard, {
  tasks: [pendingTaskA, { ...mockTask, subtasks: mockSubtasks.map((subtask, i) => ({ ...subtask, isDone: i === 1 })) }],
  selectedTaskId: mockTask.id,
  clockFormat: '24h',
}));
const buttons = focusMarkup.match(/<button\b[^>]*>/g) ?? [];
for (const [label, state] of [
  ['Toggle subtask: Prepare keynote material', 'false'],
  ['Toggle subtask: Review meeting details', 'true'],
]) {
  const controls = buttons.filter(button => button.includes(`aria-label="${label}"`));
  assertEqual(controls.length, 2, `Both layouts expose ${label}`);
  assert(controls.every(button => button.includes(`aria-pressed="${state}"`) && !button.includes('focus:outline-none')),
    `${label} exposes completion state and retains focus styling`);
}
const activeSelectors = buttons.filter(button => button.includes('aria-label="Focus on AI Summit Conference"'));
assertEqual(activeSelectors.length, 2, 'Both switchers name the active task');
assert(activeSelectors.every(button => button.includes('aria-current="true"')), 'Current task is announced');
const navigation = buttons.filter(button => /aria-label="(?:Previous task|Next task|Focus on [^"]+)"/.test(button));
assertEqual(navigation.length, 8, 'Both switchers still offer previous, next, and direct selection');
assert(navigation.every(button => !button.includes('focus:outline-none')), 'Switcher controls retain focus styling');
assert(!focusMarkup.includes('title="More options"'), 'There is no misleading second subtask toggle');
assert(!focusMarkup.includes('title="View subtask details"'), 'Preview buttons describe the parent task details they open');

console.log('\n=======================================');
if (failures === 0) {
  console.log('🎉 ALL PRIMARY FOCUS CARD TESTS PASSED! (0 failures)\n');
  process.exit(0);
} else {
  console.error(`💥 ${failures} TEST(S) FAILED!\n`);
  process.exit(1);
}
