import type { QuickNote } from '../types';
import { parseDeadline } from './taskDeadline';
import { calculateDayTimeRemaining, formatApproximateDuration } from './timeBudget';

export type TaskPeriod = 'All time' | 'Today' | 'Weekly' | 'Monthly' | 'Undated';
export const taskPeriods: TaskPeriod[] = ['All time', 'Today', 'Weekly', 'Monthly', 'Undated'];

export interface DateRange {
  start: Date; // inclusive, local midnight
  end: Date;   // exclusive, local midnight
}

export interface PeriodResult {
  start: Date;
  end: Date;
  availableMinutes: number;
  valid: boolean;
  error?: string;
}

// Formats workload minutes with approximation extending to at most 2 levels and compact abbreviations.
export function formatPeriodMinutes(minutes: number): string {
  return formatApproximateDuration(minutes, { allowWeeks: false });
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function localToday(now: Date): Date {
  return startOfLocalDay(now);
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function mondayOf(d: Date): Date {
  const day = startOfLocalDay(d);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
}

/** Build a local-date Date from year/month/day without UTC parsing or rollover surprises. */
export function localDate(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d);
}

/** Parse a YYYY-MM-DD string into local calendar components, rejecting malformed input. */
export function parseLocalDate(s: string): { year: number; month: number; day: number } | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!parts) return null;
  const year = +parts[1];
  const month = +parts[2];
  const day = +parts[3];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** True only when year/month/day form a real calendar date (rejects rollover e.g. 2026-02-30). */
export function isValidLocalDate(y: number, m: number, d: number): boolean {
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/**
 * Monthly auto-advance rule: inclusive end = start + one calendar month minus one day,
 * clamped at the target month end (e.g. Jan 31 -> Feb 27 inclusive / exclusive Feb 28 nonleap).
 * Returns the inclusive end Date (local midnight).
 */
export function addMonthsInclusive(start: Date, months: number): Date {
  const y = start.getFullYear();
  const m = start.getMonth();
  const d = start.getDate();
  const daysInTargetMonth = new Date(y, m + months + 1, 0).getDate(); // last day of target month
  const exclusiveDay = Math.min(d, daysInTargetMonth); // clamp rollover (Jan31 -> Feb28)
  return new Date(y, m + months, exclusiveDay - 1); // inclusive end (day before exclusive boundary)
}

/** Default local range for a period: Today = now, Weekly = Mon–Sun, Monthly = calendar month.
 *  The monthly end is built directly from year/month+1/1 so Jan 31 never rolls into March. */
function planningMidnight(now: Date, endHour: number) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return addDays(now, minutes < Math.round(endHour * 60) - 1440 ? -1 : 0);
}

export function defaultPeriodRange(period: TaskPeriod, now: Date, endHour = 24): DateRange {
  const today = planningMidnight(now, endHour);
  if (period === 'Weekly') {
    const start = mondayOf(today);
    return { start, end: addDays(start, 7) };
  }
  if (period === 'Monthly') {
    const y = today.getFullYear();
    const m = today.getMonth();
    return { start: new Date(y, m, 1), end: new Date(y, m + 1, 1) };
  }
  return { start: today, end: addDays(today, 1) };
}

export function parsePeriodDeadline(deadline: string | undefined, now: Date): Date | null {
  return parseDeadline(deadline, now);
}

export function getTaskPeriod(
  period: TaskPeriod,
  now: Date,
  schedule: { startHour: number; endHour: number; workDays?: number[] },
  range?: DateRange
): PeriodResult {
  const requested = range ?? defaultPeriodRange(period, now, schedule.endHour);
  const start = startOfLocalDay(requested.start);
  const end = startOfLocalDay(requested.end);

  const valid = end > start;
  const error = valid ? undefined : 'Start date must be before end date.';

  let availableMinutes = 0;
  if (valid) {
    const today = planningMidnight(now, schedule.endHour);
    let day = start < today ? today : start;
    while (day < end) {
      availableMinutes += calculateDayTimeRemaining(
        +day === +today ? now : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, Math.round(schedule.startHour * 60)), schedule.startHour, schedule.endHour, schedule.workDays
      ).totalMinutes;
      day = addDays(day, 1);
    }
  }

  return { start, end, availableMinutes: Math.floor(availableMinutes), valid, error };
}

export function tasksInPeriod(
  notes: QuickNote[],
  period: TaskPeriod,
  now: Date,
  range: { start: Date; end: Date },
  endHour = 24,
): QuickNote[] {
  const offset = Math.max(0, Math.round(endHour * 60) - 1440);
  const start = new Date(range.start).setMinutes(offset);
  const end = new Date(range.end).setMinutes(offset);
  return notes.filter((task) => {
    if (period === 'All time') return true;
    const due = parsePeriodDeadline(task.deadline, now);
    if (period === 'Undated') return !due;
    // Date-scoped views: only tasks due inside [start, end). No undated tasks,
    // no carry-forward of overdue work from outside the range, completion ignored.
    if (!due) return false;
    return +due >= start && +due < end;
  });
}

/** Tasks with a valid deadline falling inside actual local today, including clock-only deadlines. */
export function tasksDueToday(notes: QuickNote[], now: Date): QuickNote[] {
  const today = startOfLocalDay(now);
  const tomorrow = addDays(today, 1);
  return notes.filter((task) => {
    const due = parsePeriodDeadline(task.deadline, now);
    return due != null && due >= today && due < tomorrow;
  });
}
