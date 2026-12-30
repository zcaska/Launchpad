import type { Capacity } from '../../utils/planning/types';
import { formatEventTime } from '../../utils/textFormatting';
import { formatMinutesToHours } from '../../utils/timeBudget';

export const minutes = formatMinutesToHours;
export const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
export function displayClock(n: number, format: '12h' | '24h') {
  return format === '24h' ? clock(n === 1440 ? 1440 : n % 1440) : formatEventTime(clock(n % 1440), format);
}
export function clockRange(start: number, end: number, format: '12h' | '24h') {
  const from = displayClock(start, format);
  const to = displayClock(end, format);
  return (format === '12h' && from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from) + '–' + to;
}
export function loadLabel(c: Capacity) {
  if (c.shortfall) return minutes(c.shortfall) + ' over';
  if (c.unscheduledIds.length) return 'Check deadlines';
  if (c.conflicts) return 'Check times';
  if (!c.available) return 'Off';
  if (c.required > c.target) return minutes(c.required - c.target) + ' into buffer';
  if (c.required === c.target) return 'At target';
  return minutes(c.target - c.required) + ' to target';
}
