import { useState } from 'react';
import type { DaySchedule } from '../../types';
import type { Capacity, FixedBlock } from '../../utils/planning/types';
import { displayClock, clockRange } from './format';

type Interval = { start: number; end: number };
type StripProps = {
  schedule: Pick<DaySchedule, 'startHour' | 'endHour'>;
  format: '12h' | '24h';
  budget: Pick<Capacity, 'windows' | 'slots'>;
  events: FixedBlock[];
  now?: Date;
};

// Keep a shared working-hours scale, extending it for commitments outside it.
// A daily limit caps total effort, so it must never shorten a calendar window.
export function stripRange({startHour, endHour}: StripProps['schedule'], events: Interval[]) {
  const start = Math.min(startHour * 60, ...events.map(e => e.start));
  const end = Math.max(start + 1, (endHour <= startHour ? endHour + 24 : endHour) * 60, ...events.map(e => e.end));
  const position = (minute: number) => Math.max(0, Math.min(100, 100 * (minute - start) / (end - start)));
  return { start, end, position };
}

export function openIntervals({windows, slots}: StripProps['budget']) {
  const sorted = [...slots].sort((a, b) => a.start - b.start);
  const free: Interval[] = [];
  let index = 0;
  for (const window of windows) {
    let start = window.start;
    while (index < sorted.length && sorted[index].start < window.end) {
      const slot = sorted[index++];
      if (slot.start > start) free.push({ start, end: slot.start });
      start = Math.max(start, slot.end);
    }
    if (start < window.end) free.push({ start, end: window.end });
  }
  return free;
}

export function DayStrip({schedule, format, budget, events, now}: StripProps) {
  const [preview, setPreview] = useState('');
  const {start, end, position} = stripRange(schedule, events);
  const minute = now && now.getHours() * 60 + now.getMinutes();
  const current = minute !== undefined && (schedule.endHour > 24 ? minute < (schedule.endHour - 24) * 60 : schedule.endHour <= schedule.startHour && minute < schedule.endHour * 60) ? minute + 1440 : minute;
  const time = (n: number) => displayClock(n, format);
  const part = (interval: Interval) => ({
    left: position(interval.start) + '%',
    width: (position(interval.end) - position(interval.start)) + '%',
  });
  const segment = (kind: string, label: string, interval: Interval, id: string | number) => {
    const range = clockRange(interval.start, interval.end, format);
    return <i key={kind + id} className={kind} style={part(interval)} title={label + ' ' + range}
      onMouseEnter={() => setPreview(range + ' · ' + label)} onMouseLeave={() => setPreview('')} />;
  };
  return <span className="day-strip" aria-hidden="true">
    <span className="day-strip-track">
      {budget.windows.map(w => segment('ds-open', 'Available', w, w.start))}
      {events.map(e => segment('ds-event', e.title, e, e.id))}
      {current !== undefined && current >= start && current < end &&
        <i className="ds-now" style={{left: position(current) + '%'}} title={time(current)} />}
    </span>
    <span className="day-strip-labels">
      {preview ? <span className="ds-preview">{preview}</span> : <><span>{time(start)}</span><span>{time(end)}</span></>}
    </span>
  </span>;
}
