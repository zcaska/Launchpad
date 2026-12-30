import assert from 'node:assert/strict';
import { moveFocusSubtask } from './focusSubtasks';
import type { Subtask } from '../../types';

const tasks: Subtask[] = [
  { id: 'read', text: 'Read the lecture notes', isDone: true, durationMinutes: 20 },
  { id: 'solve', text: 'Solve the equations', isDone: false, durationMinutes: 60 },
  { id: 'review', text: 'Review the explanation', isDone: false },
];
const reordered = moveFocusSubtask(tasks, 'solve', -1);
assert.deepEqual(reordered.map(task => task.id), ['solve', 'read', 'review']);
assert.equal(reordered[0], tasks[1], 'moving preserves completion, text, estimate and identity');
assert.deepEqual(tasks.map(task => task.id), ['read', 'solve', 'review'], 'draft reorder leaves original order intact');
assert.deepEqual(moveFocusSubtask(reordered, 'solve', 1), tasks);
assert.equal(moveFocusSubtask(tasks, 'read', -1), tasks);
assert.equal(moveFocusSubtask(tasks, 'review', 1), tasks);
assert.equal(moveFocusSubtask(tasks, 'missing', 1), tasks);
console.log('Subtask reorder preserves original drafts, IDs, estimates and completion state.');
