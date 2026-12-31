import { useEffect, useState } from 'react';
import { DEFAULT_SEED_DATA } from '../../data/seedData';
import type { DaySchedule } from '../../types';
import { phaseTitle, phaseWindows } from '../../utils/planning/phaseClock';
import { formatMinutesToHours as duration } from '../../utils/timeBudget';
import { FocusTick } from './FocusTick';

const dayMinutes = 24 * 60;
const center = 100;
const radius = 94;
const tightMargin = 15 * 60000;

function point(minute: number, distance: number) {
  const angle = minute / dayMinutes * 2 * Math.PI;
  return { x: center + Math.sin(angle) * distance, y: center - Math.cos(angle) * distance };
}

function sector(start: number, span: number) {
  const from = point(start, radius);
  const to = point(start + span, radius);
  return `M100 100 L${from.x} ${from.y} A${radius} ${radius} 0 ${span > dayMinutes / 2 ? 1 : 0} 1 ${to.x} ${to.y} Z`;
}

// Local wall time places the hand, phase boundaries and deadline on one dial.
function dialMinute(date: Date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

function localTimelineMinute(date: Date) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 60000;
  return day + dialMinute(date);
}

export function FocusClock({ minutes, deadline, running, schedule }: {
  minutes: number; deadline?: number; running: boolean; schedule?: DaySchedule;
}) {
  const [now, setNow] = useState(Date.now);
  const [started, setStarted] = useState<number>();
  useEffect(() => setStarted(running ? Date.now() : undefined), [running]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const time = new Date(now);
  const windows = phaseWindows(schedule ?? DEFAULT_SEED_DATA.settings.daySchedule);
  const origin = windows[0].start;
  const current = dialMinute(time) - origin;
  const hand = point(current, 49);
  const elapsed = running && started !== undefined ? Math.max(0, now - started) : 0;
  const estimatedWork = Math.max(0, minutes * 60000 - elapsed);
  const left = deadline === undefined ? undefined : deadline - now;
  const buffer = left === undefined ? undefined : left - estimatedWork;
  const status = buffer === undefined ? undefined : buffer < 0 || left! <= 0 ? 'short' : buffer <= tightMargin ? 'tight' : 'ample';
  const span = deadline === undefined || left === undefined || left <= 0 ? 0
    : Math.max(0.1, localTimelineMinute(new Date(deadline)) - localTimelineMinute(time));
  const label = left === undefined ? undefined : left <= 0 ? 'Overdue' : `${duration(Math.ceil(left / 60000))} left`;
  const accessibleStatus = status === 'short' ? 'Less time than estimated work' : status === 'tight' ? 'Tight deadline' : 'Time to spare';

  return <aside className="lp-clock" aria-label="Task timing" data-deadline={status}>
    <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <circle cx={center} cy={center} r={radius} fill="#15252f" />
      {windows.map(({ id, start, end }, index) =>
        <path key={id} d={sector(start - origin, end - start)} fill={index % 2 ? '#263b43' : '#20333d'} />)}
      {span >= dayMinutes
        ? <circle className="lp-clock-shade" cx={center} cy={center} r={radius} />
        : span > 0 && <path className="lp-clock-shade" d={sector(current, span)} />}
      <circle className="lp-clock-rim" cx={center} cy={center} r={radius} fill="none" strokeWidth="1.5" />
      {Array.from({ length: 24 }, (_, hour) => {
        const start = point(hour * 60 - origin, 85);
        const end = point(hour * 60 - origin, 90);
        return <line key={hour} x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="#dceae7" opacity=".32" />;
      })}
      {windows.map(({ id, start, end }) => {
        const edge = point(start - origin, radius);
        const title = point((start + end) / 2 - origin, 68);
        return <g key={id}>
          <line x1={center} y1={center} x2={edge.x} y2={edge.y} stroke="#c6d7dc" opacity=".18" />
          <text x={title.x} y={title.y} textAnchor="middle" dominantBaseline="central" fill="#eef7f6" fontSize="10">
            {phaseTitle(id)}
          </text>
        </g>;
      })}
      <line x1={center} y1={center} x2={hand.x} y2={hand.y} stroke="#f4fbf9" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx={center} cy={center} r="3.5" fill="#f4fbf9" />
    </svg>
    <div className="lp-clock-caption">
      {label && <span>{label}{left! > 0 && <span className="sr-only">. {accessibleStatus}</span>}</span>}
      <FocusTick running={running}/>
    </div>
  </aside>;
}
