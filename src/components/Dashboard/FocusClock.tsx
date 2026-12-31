import { useEffect, useId, useState } from 'react';
import { formatMinutesToHours as duration } from '../../utils/timeBudget';
import { FocusTick } from './FocusTick';

const ticks = Array.from({ length: 60 }, (_, i) => (
  <line key={i} x1="100" x2="100" y1="19" y2={i % 5 ? 22 : 26}
    stroke={i % 5 ? '#547378' : '#b7d7d2'} strokeWidth={i % 5 ? 1 : 2}
    transform={`rotate(${i * 6} 100 100)`} />
));

export function FocusClock({ minutes, deadline, running, clockFormat }: {
  minutes: number; deadline?: number; running: boolean; clockFormat: '12h' | '24h';
}) {
  const [now, setNow] = useState(Date.now);
  const face = useId();
  const [started, setStarted] = useState<number | undefined>();
  useEffect(() => setStarted(running ? Date.now() : undefined), [running]);
  const work = Math.max(0, minutes - (started ? Math.max(0, Math.floor((now - started) / 60000)) : 0));
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const time = new Date(now);
  const seconds = time.getSeconds();
  const angle = (timestamp: number) => {
    const date = new Date(timestamp);
    return (date.getHours() % 12) * 30 + date.getMinutes() / 2 + date.getSeconds() / 120;
  };
  const currentAngle = angle(now);
  const finish = started === undefined
    ? now + minutes * 60000
    : Math.max(now, started + minutes * 60000);
  const left = deadline === undefined ? undefined : Math.ceil((deadline - now) / 60000);
  const short = deadline === undefined ? 0 : Math.min(work, Math.ceil(Math.max(0, finish - deadline) / 60000));
  const clock = (timestamp: number) => new Date(timestamp).toLocaleTimeString([], {
    hour: 'numeric', minute: '2-digit', hour12: clockFormat === '12h',
    ...(new Date(timestamp).toDateString() !== time.toDateString() ? { month: 'short', day: 'numeric' } : {}),
  });
  const deadlineLabel = left === undefined ? undefined
    : left > 0 ? duration(left) + ' left' : 'Deadline reached';
  const arc = (start: number, end: number, color: string) => Math.min(720, end) > start &&
    <circle cx="100" cy="100" r="91" fill="none" stroke={color} strokeWidth="6" pathLength="720"
      strokeDasharray={`${Math.min(720, end) - start} 720`} transform={`rotate(${currentAngle - 90 + start / 2} 100 100)`} />;

  return <aside className="lp-clock" aria-label="Task timing">
    <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <defs><radialGradient id={face} cx=".38" cy=".25" r=".8">
        <stop stopColor="#29464c"/><stop offset="1" stopColor="#101f29"/>
      </radialGradient></defs>
      <circle cx="100" cy="100" r="96" fill={`url(#${face})`} stroke="#668887" strokeOpacity=".4"/>
      <circle cx="100" cy="100" r="91" fill="none" stroke="#385459" strokeWidth="5"/>
      {arc(0, work - short, '#8cdec7')}
      {short > 0 && arc(work - short, work, '#ffad82')}
      {ticks}
      {[12, 3, 6, 9].map((n,i) => <text key={n} x={[100,164,100,36][i]} y={[40,104,168,104][i]} textAnchor="middle" fontSize="12" fill="#c3dedb">{n}</text>)}
      <g strokeLinecap="round">
        {deadline !== undefined && <path data-clock-hand="deadline" d="M100 100V24"
          stroke="#ffbd90" strokeWidth="2.5" strokeDasharray="4 4" transform={`rotate(${angle(deadline)} 100 100)`} />}
        <path data-clock-hand="finish" d="M100 100V47" stroke="#a1e7d1" strokeWidth="4"
          transform={`rotate(${angle(finish)} 100 100)`}/>
        <path data-clock-hand="now" d="M100 104V66" stroke="#effbf9" strokeWidth="5"
          transform={`rotate(${currentAngle} 100 100)`}/>
        <path d="M100 108V30" stroke="#a0b0b7" strokeOpacity=".65" strokeWidth="1"
          transform={`rotate(${seconds * 6} 100 100)`}/>
      </g>
      <circle cx="100" cy="100" r="4" fill="#ffbd90"/>
    </svg>
    <div className="lp-clock-caption">
      <dl className="lp-clock-key">
        <div data-time="now"><dt>Now</dt><dd>{clock(now)}</dd></div>
        <div data-time="finish"><dt>{running ? 'Est. finish' : 'Finish if started now'}</dt>
          <dd>{clock(finish)} <small>{duration(work)} {running ? 'left' : 'of work'}</small></dd></div>
        {deadline !== undefined && <div data-time="deadline"><dt>Due</dt>
          <dd>{clock(deadline)} <small>{deadlineLabel}</small></dd></div>}
        {short > 0 && left !== undefined && left > 0 && <div data-time="deadline">
          <dt>Shortfall</dt><dd>{duration(short)}</dd></div>}
      </dl>
      <FocusTick running={running}/>
    </div>
  </aside>;
}
