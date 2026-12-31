import { useEffect, useId, useState } from 'react';
import { formatMinutesToHours as duration } from '../../utils/timeBudget';
import { FocusTick } from './FocusTick';

const ticks = Array.from({ length: 60 }, (_, i) => (
  <line key={i} x1="100" x2="100" y1="19" y2={i % 5 ? 22 : 26}
    stroke={i % 5 ? '#547378' : '#b7d7d2'} strokeWidth={i % 5 ? 1 : 2}
    transform={`rotate(${i * 6} 100 100)`} />
));

export function FocusClock({ minutes, deadline, running }: {
  minutes: number; deadline?: number; running: boolean;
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
  const minute = time.getMinutes() + seconds / 60;
  const hour = (time.getHours() % 12) * 30 + minute / 2;
  const left = deadline === undefined ? undefined : Math.ceil((deadline - now) / 60000);
  const upcoming = left !== undefined && left > 0;
  const short = upcoming ? Math.max(0, work - left) : 0;
  const label = upcoming ? duration(left) + ' until due' : duration(work) + (running ? ' left' : ' estimated');
  const arc = (start: number, end: number, color: string) => end > start &&
    <circle cx="100" cy="100" r="91" fill="none" stroke={color} strokeWidth="6" pathLength="720"
      strokeDasharray={`${Math.min(720, end) - start} 720`} transform={`rotate(${hour - 90 + start / 2} 100 100)`} />;

  return <aside className="lp-clock" aria-label="Task timing">
    <svg viewBox="0 0 200 200" role="img" aria-label={`Current time ${time.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}. Estimated work remaining ${duration(work)}. Outer ring shows up to 12 hours of work.`}>
      <defs><radialGradient id={face} cx=".38" cy=".25" r=".8">
        <stop stopColor="#29464c"/><stop offset="1" stopColor="#101f29"/>
      </radialGradient></defs>
      <circle cx="100" cy="100" r="96" fill={`url(#${face})`} stroke="#668887" strokeOpacity=".4"/>
      <circle cx="100" cy="100" r="91" fill="none" stroke="#385459" strokeWidth="5"/>
      {arc(0, work - short, '#8cdec7')}
      {short > 0 && arc(work - short, work, '#ffad82')}
      {upcoming && left <= 720 && <circle cx="100" cy="9" r="4" stroke="#17262e" strokeWidth="1.5" fill="#ffbd90" transform={`rotate(${hour + left / 2} 100 100)`} />}
      {ticks}
      {[12, 3, 6, 9].map((n,i) => <text key={n} x={[100,164,100,36][i]} y={[40,104,168,104][i]} textAnchor="middle" fontSize="12" fill="#c3dedb">{n}</text>)}
      <g strokeLinecap="round">
        <path d="M100 104V58" stroke="#effbf9" strokeWidth="5" transform={`rotate(${hour} 100 100)`}/>
        <path d="M100 106V34" stroke="#a1e7d1" strokeWidth="3" transform={`rotate(${minute * 6} 100 100)`}/>
        <path d="M100 112V27" stroke="#ffbd90" strokeWidth="1.3" transform={`rotate(${seconds * 6} 100 100)`}/>
      </g>
      <circle cx="100" cy="100" r="4" fill="#ffbd90"/>
    </svg>
    <div className="lp-clock-caption">
      <div>{label}{short > 0 && <small>{duration(short)} short</small>}</div>
      <FocusTick running={running}/>
    </div>
  </aside>;
}
