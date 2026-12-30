import type { DaySchedule } from '../../types';
import { phases, type Phase } from './types';

export function validPhaseStarts(value: unknown, startHour: number, endHour: number): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3
    && value.every((minute, index) => Number.isInteger(minute)
      && minute > (index ? value[index - 1] : startHour * 60) && minute < endHour * 60);
}

/** Contiguous local-minute windows; values above 1440 belong to the following calendar day. */
export function phaseWindows(schedule: DaySchedule): { id: Phase; start: number; end: number }[] {
  const start = Math.round(schedule.startHour * 60);
  const end = Math.round(schedule.endHour * 60);
  const defaults: [number, number, number] = [660, 960, 1200];
  const inner = validPhaseStarts(schedule.phaseStarts, schedule.startHour, schedule.endHour)
    ? schedule.phaseStarts
    : validPhaseStarts(defaults, schedule.startHour, schedule.endHour)
      ? defaults
      : [1, 2, 3].map(part => start + Math.round((end - start) * part / 4));
  const boundaries = [start, ...inner, end];
  return phases.map((id, index) => ({ id, start: boundaries[index], end: boundaries[index + 1] }));
}

export function planningMinute(now: Date, schedule: DaySchedule): number {
  const minute = now.getHours() * 60 + now.getMinutes();
  return minute < Math.round(schedule.endHour * 60) - 1440 ? minute + 1440 : minute;
}

export function planningDate(now: Date, schedule: DaySchedule): string {
  const date = new Date(now);
  if (planningMinute(now, schedule) >= 1440) date.setDate(date.getDate() - 1);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function currentPhase(now: Date, schedule: DaySchedule): Phase | undefined {
  const minute = planningMinute(now, schedule);
  return phaseWindows(schedule).find(window => minute >= window.start && minute < window.end)?.id;
}

export function phaseTitle(id?: Phase): string {
  return id ? id[0].toUpperCase() + id.slice(1) : 'Choose phase';
}
