import type { QuickNote, Subtask, TaskUrl } from '../../types';
import type { CastleEconomy } from '../../utils/castleEconomy';
import { sumSubtaskMinutes } from '../../utils/estimatedDuration';
import { formatLocalYMD } from './taskDeadlineEditor';
import { parseDeadline } from '../../utils/taskDeadline';

export { sumSubtaskMinutes as completeChecklistEstimate } from '../../utils/estimatedDuration';

export function deadlineValidationError(deadline: string | undefined, now: Date, original?: string): string | undefined {
  if (!deadline || deadline === original) return undefined;
  const due = parseDeadline(deadline, now);
  if (!due) return 'Choose a valid deadline.';
  if (due.getTime() <= now.getTime()) return 'Choose a future deadline. Date-only deadlines last until the end of the day.';
  return undefined;
}

export function normalizeTaskUrl(raw: string): string | undefined {
  const text = raw.trim();
  if (!text || /\s/.test(text) || (/^[a-z][a-z\d+.-]*:/i.test(text) && !/^https?:\/\//i.test(text))) return undefined;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) return undefined;
    return url.href;
  } catch { return undefined; }
}

export function appendPendingUrl(urls: TaskUrl[], raw: string, title: string): { urls: TaskUrl[]; error?: string } {
  if (!raw.trim()) return title.trim() ? { urls, error: 'Enter an address for the pending link, or clear its title.' } : { urls };
  const url = normalizeTaskUrl(raw);
  if (!url) return { urls, error: 'Enter a valid HTTP or HTTPS address.' };
  if (urls.some(item => normalizeTaskUrl(item.url) === url)) return { urls, error: 'This link is already attached. Clear the pending address or use another link.' };
  return { urls: [...urls, { id: `url-${crypto.randomUUID()}`, url, title: title.trim() || undefined }] };
}

export function appendPendingSubtask(subtasks: Subtask[], text: string, rawMinutes: string): { subtasks: Subtask[]; error?: string } {
  if (!text.trim()) return rawMinutes.trim() ? { subtasks, error: 'Name the pending checklist item, or clear its estimate.' } : { subtasks };
  const minutes = rawMinutes.trim() ? Number(rawMinutes) : undefined;
  if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 1 || minutes > 525600)) return { subtasks, error: 'Checklist estimates must be whole minutes from 1 to 525600.' };
  return { subtasks: [...subtasks, { id: `sub-${crypto.randomUUID()}`, text: text.trim(), isDone: false, durationMinutes: minutes }] };
}

export function findDuplicateTask(draft: { text: string; deadline?: string }, notes: QuickNote[], now: Date, editingId?: string | null): QuickNote | undefined {
  const due = parseDeadline(draft.deadline, now);
  const sameDeadline = (value?: string) => {
    if (!draft.deadline || !value) return !draft.deadline && !value;
    const other = parseDeadline(value, now);
    if (!due || !other) return value === draft.deadline;
    return due.getTime() === other.getTime();
  };
  return draft.text.trim() ? notes.find(note => note.id !== editingId && !note.isDone && note.text.trim().toLocaleLowerCase() === draft.text.trim().toLocaleLowerCase() && sameDeadline(note.deadline)) : undefined;
}

export function taskPlanningWarnings(draft: { text: string; deadline?: string; durationMinutes: number }, notes: QuickNote[], now: Date, availableMinutes?: number, editingId?: string | null): string[] {
  const warnings: string[] = [];
  const due = parseDeadline(draft.deadline, now);
  if (due && due.getTime() > now.getTime() && draft.durationMinutes > (due.getTime() - now.getTime()) / 60000) warnings.push(`The estimate exceeds the time before this deadline by ${Math.ceil(draft.durationMinutes - (due.getTime() - now.getTime()) / 60000)} min. You can still save it.`);
  if (findDuplicateTask(draft, notes, now, editingId)) warnings.push('An unfinished task already has this title and deadline. You can still save another.');
  if (due && due.toDateString() === now.toDateString() && availableMinutes !== undefined) {
    const workload = notes.filter(note => note.id !== editingId && !note.isDone && parseDeadline(note.deadline, now)?.toDateString() === now.toDateString())
      .reduce((sum, note) => sum + (sumSubtaskMinutes(note.subtasks ?? []) ?? note.durationMinutes ?? 0), 0);
    const over = Math.ceil(workload + draft.durationMinutes - availableMinutes);
    if (over > 0) warnings.push(`Today’s estimated workload is ${over} min over your remaining workday. You can still save this task.`);
  }
  return warnings;
}

export function activeTaskCommitment(taskId: string, economy: CastleEconomy | undefined, now: Date) {
  const day = formatLocalYMD(now);
  if (!economy || economy.activatedOn > day || economy.ledger.some(entry => entry.id === `shortfall:${day}`) || economy.ledgerArchive?.entryIds.includes(`shortfall:${day}`)) return undefined;
  return economy.commitments.find(item => item.id === taskId && item.date === day && !item.completed && !item.replacementIds);
}

export function taskDeletionWarning(task: QuickNote, economy?: CastleEconomy, now = new Date()): string | undefined {
  const warnings: string[] = [];
  if (task.pendingReflection || task.pendingProgress?.length) warnings.push('This task has work awaiting review. Deleting it removes that unregistered work from review.');
  if (activeTaskCommitment(task.id, economy, now)) warnings.push('Its existing castle commitment remains due; deleting the task does not cancel its obligation or penalties.');
  return warnings.length ? `${warnings.join(' ')} Delete this task?` : undefined;
}
