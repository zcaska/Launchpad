import type { QuickNote, Subtask, TaskUrl } from '../../types';
import type { CastleEconomy } from '../../utils/castleEconomy';
import { sumSubtaskMinutes } from '../../utils/estimatedDuration';
import { formatLocalYMD } from './taskDeadlineEditor';
import { parseDeadline } from '../../utils/taskDeadline';
import { scheduleConflict, type ScheduleConflict } from '../../utils/planning/conflict';
import { remaining } from '../../utils/planning/rules';
import { planningDate } from '../../utils/planning/phaseClock';
import { dateKey, type Context } from '../../utils/planning/types';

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

export function taskPlanningConflict(
  draft: { text: string; deadline?: string; durationMinutes: number; priority?: QuickNote['priority'] },
  notes: QuickNote[],
  now: Date,
  availableMinutes?: number,
  editingId?: string | null,
  planningContext?: Context,
): ScheduleConflict | undefined {
  if (!draft.text.trim()) return;
  const due = parseDeadline(draft.deadline, now);
  const dayFor = (date: Date) => planningContext
    ? planningDate(date, planningContext.data.settings.daySchedule) : dateKey(date);
  const today = dayFor(now);
  const placed = editingId && planningContext?.plan.allocations.find(item => item.taskId === editingId);
  const scheduled = placed && placed.date >= today ? placed.date : undefined;
  if (!due && !scheduled) return;

  const original = editingId ? notes.find(task => task.id === editingId) : undefined;
  if (original?.isDone || original?.pendingReflection) return;
  const candidate: QuickNote = {
    ...original,
    ...draft,
    deadline: draft.deadline,
    id: editingId ?? '__task-planning-draft__',
    createdAt: original?.createdAt ?? now.getTime(),
    text: draft.text.trim(),
    isDone: false,
  };
  const minutes = remaining(candidate);
  // Renaming work or reducing its estimate should not trigger another decision.
  if (original && original.deadline === candidate.deadline &&
      (original.priority ?? 'medium') === (candidate.priority ?? 'medium') && minutes <= remaining(original)) return;

  // Before the first plan, Today counts only today's deadlines. Future dates
  // still need the user's working hours and days off.
  const standaloneToday = planningContext && !planningContext.data.planning &&
    !planningContext.plan.allocations.length && !planningContext.plan.blocks?.length &&
    availableMinutes !== undefined && due && dayFor(due) === today;
  if (planningContext && !standaloneToday) {
    const cutoff = due && dayFor(due);
    const day = scheduled ?? (cutoff && cutoff > today ? cutoff : today);
    const quickNotes = original
      ? notes.map(task => task.id === editingId ? candidate : task)
      : [...notes, candidate];
    return scheduleConflict({
      ...planningContext,
      data: { ...planningContext.data, quickNotes },
      now,
    }, candidate, day, { ...planningContext, now });
  }

  if (!due) return;
  const day = dayFor(due);
  const untilDue = Math.floor((due.getTime() - now.getTime()) / 60000);
  if (day === today && availableMinutes !== undefined) {
    const workload = notes
      .filter(note => note.id !== editingId && !note.isDone && !note.pendingReflection &&
        !!note.deadline && dayFor(parseDeadline(note.deadline, now) ?? new Date(0)) === today)
      .reduce((sum, note) => sum + remaining({
        ...note, durationMinutes: sumSubtaskMinutes(note.subtasks ?? []) ?? note.durationMinutes,
      }), 0);
    const required = workload + minutes;
    if (required > availableMinutes) return { day, kind: 'over', required, available: availableMinutes, minutes };
  }
  if (untilDue >= 0 && minutes > untilDue) {
    return { day, kind: 'cutoff', required: minutes, available: untilDue, deadline: due, minutes };
  }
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
