import type { Subtask } from '../../types';

export function moveFocusSubtask(items: Subtask[], id: string, direction: -1 | 1): Subtask[] {
  const from = items.findIndex(item => item.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
