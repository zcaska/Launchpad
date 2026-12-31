import { useEffect, useState } from 'react';
import { formatMinutesToHours as duration } from '../../utils/timeBudget';

const dialMinutes = 12 * 60;
const center = 110;
const rimRadius = 104;
const faceRadius = 99;
const tightMargin = 15 * 60000;

function point(turn: number, distance: number) {
  const angle = turn * 2 * Math.PI;
  return { x: center + Math.sin(angle) * distance, y: center - Math.cos(angle) * distance };
}

function deadlineSector(start: number, minutes: number) {
  const from = point(start / dialMinutes, faceRadius);
  const to = point((start + minutes) / dialMinutes, faceRadius);
  return `M${center} ${center} L${from.x} ${from.y} A${faceRadius} ${faceRadius} 0 ${minutes > dialMinutes / 2 ? 1 : 0} 1 ${to.x} ${to.y} Z`;
}

function dialMinute(date: Date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

function localTimelineMinute(date: Date) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 60000;
  return day + dialMinute(date);
}

const dialMarkings = <>
  {Array.from({ length: 60 }, (_, tick) => {
    const major = tick % 5 === 0;
    const inner = point(tick / 60, major ? 88 : 92);
    const outer = point(tick / 60, 96);
    return <line key={tick} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y}
      stroke="#dceae7" opacity={major ? '.8' : '.32'} />;
  })}
  {Array.from({ length: 12 }, (_, hourIndex) => {
    const number = hourIndex || 12;
    const position = point(hourIndex / 12, 76);
    return <text key={number} x={position.x} y={position.y} textAnchor="middle" dominantBaseline="central"
      fill="#f4fbf9" fontSize={number % 3 === 0 ? 15 : 13} fontWeight="600">{number}</text>;
  })}
</>;

export function FocusClock({ minutes, deadline, running, clockFormat, compact = false }: {
  minutes: number;
  deadline?: number;
  running: boolean;
  clockFormat: '12h' | '24h';
  compact?: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  const [started, setStarted] = useState<number>();
  useEffect(() => setStarted(running ? Date.now() : undefined), [running]);
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => setNow(Date.now());
    function syncVisibility() {
      window.clearInterval(timer);
      if (!document.hidden) {
        refresh();
        timer = window.setInterval(refresh, 1000);
      }
    }
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  const time = new Date(now);
  const current = dialMinute(time);
  const second = time.getSeconds();
  const minute = time.getMinutes() + second / 60;
  const hour = time.getHours() + minute / 60;
  const hands = [
    { id: 'hour', end: point(hour / 12, 46), width: 4.5, color: '#f4fbf9' },
    { id: 'minute', end: point(minute / 60, 65), width: 3, color: '#f4fbf9' },
    { id: 'second', end: point(second / 60, 89), width: 1.4, color: '#99dace' },
  ];
  const elapsed = running && started !== undefined ? Math.max(0, now - started) : 0;
  const estimatedWork = Math.max(0, minutes * 60000 - elapsed);
  const left = deadline === undefined ? undefined : deadline - now;
  const buffer = left === undefined ? undefined : left - estimatedWork;
  const status = left === undefined || buffer === undefined ? undefined
    : left <= 0 || buffer < 0 ? 'short' : buffer <= tightMargin ? 'tight' : 'ample';
  const span = deadline === undefined || left === undefined || left <= 0 ? 0
    : Math.max(0.1, localTimelineMinute(new Date(deadline)) - localTimelineMinute(time));
  const label = left === undefined ? undefined : left <= 0 ? 'Overdue' : `${duration(Math.ceil(left / 60000))} left`;
  const currentTime = time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: clockFormat === '12h' });
  const accessibleStatus = status === 'short' ? 'Less time than estimated work' : status === 'tight' ? 'Tight deadline' : 'Time to spare';

  const Container = compact ? 'span' : 'aside';
  return <Container className="lp-clock" aria-label={compact ? undefined : 'Task timing'} data-deadline={status}>
    <svg viewBox="0 0 220 220" role={compact ? undefined : 'img'}
      aria-hidden={compact || undefined} aria-label={compact ? undefined : `Current time ${currentTime}`} focusable="false">
      <circle cx={center} cy={center} r={rimRadius} fill="#1b2e38" stroke="#59747d" />
      <circle cx={center} cy={center} r={faceRadius} fill="#15252f" stroke="#4a626d" />
      {span >= dialMinutes
        ? <circle className="lp-clock-shade" cx={center} cy={center} r={faceRadius} />
        : span > 0 && <path className="lp-clock-shade" d={deadlineSector(current, span)} />}
      {dialMarkings}
      {hands.map(({ id, end, width, color }) =>
        <line key={id} data-clock-hand={id} x1={center} y1={center} x2={end.x} y2={end.y}
          stroke={color} strokeWidth={width} strokeLinecap="round" />)}
      <circle cx={center} cy={center} r="3.5" fill="#f4fbf9" />
    </svg>
    <span className="lp-clock-caption">
      {label && <span>{label}{left !== undefined && left > 0 && <span className="sr-only">. {accessibleStatus}</span>}</span>}
    </span>
  </Container>;
}
