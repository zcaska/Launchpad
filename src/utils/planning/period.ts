import { dateKey } from './types';

export type PlanView = 'day' | 'week' | 'month';
export const BOARD_DAYS = 6;
export const local = (key: string) => new Date(key + 'T12:00:00');

export function advance(key: string, days: number) {
  const d = local(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

export function periodDates(key: string, view: PlanView, weekOrigin = key) {
  if (view === 'day') return [key];
  const d = local(key);
  if (view === 'week') {
    // ISO date-only values use UTC midnight, so DST cannot shift a page boundary.
    const distance = (Date.parse(key) - Date.parse(weekOrigin)) / 86400000;
    const offset = ((distance % BOARD_DAYS) + BOARD_DAYS) % BOARD_DAYS;
    return Array.from({ length: BOARD_DAYS }, (_, i) => advance(key, i - offset));
  }
  d.setMonth(d.getMonth() + 1, 0);
  return Array.from({ length: d.getDate() }, (_, i) => advance(key.slice(0, 8) + '01', i));
}

export function shiftPeriod(
  key: string,
  view: PlanView,
  direction: number,
  preferredDay = local(key).getDate(),
) {
  if (view !== 'month') return advance(key, direction * (view === 'week' ? BOARD_DAYS : 1));
  const d = local(key);
  d.setMonth(d.getMonth() + direction + 1, 0);
  d.setDate(Math.min(preferredDay, d.getDate()));
  return dateKey(d);
}
