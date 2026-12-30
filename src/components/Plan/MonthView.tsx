import type { CSSProperties } from 'react';
import { Lock, WarningCircle } from '@phosphor-icons/react';
import { conflictsOn, dayWork } from '../../utils/planning/board';
import { advance, local } from '../../utils/planning/period';
import { type Capacity, type Context } from '../../utils/planning/types';
import { displayClock, loadLabel, minutes } from './format';
import './MonthView.css';
import { planningDate, phaseTitle } from '../../utils/planning/phaseClock';

interface Props {
  ctx: Context;
  date: string;
  days: { day: string; c: Capacity }[];
  openDay: (day: string) => void;
  openWeek: (day: string) => void;
}

export default function MonthView({ ctx, date, days, openDay }: Props) {
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const first = days[0].day;
  const offset = (local(first).getDay() + 6) % 7;
  const weeks = Math.ceil((offset + days.length) / 7);
  const names = new Map(
    ctx.data.quickNotes.filter((t) => !t.isDone && !t.pendingReflection).map((t) => [t.id, t.text]),
  );
  const blocks = [...(ctx.plan.blocks ?? [])].sort((a, b) => a.start - b.start);
  const start = advance(first, -offset);
  return (
    <section className="mp" aria-label="Monthly workload">
      <div className="mp-grid">
        <div className="mp-heading">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>
              {local(advance(start, i)).toLocaleDateString(undefined, { weekday: 'short' })}
            </span>
          ))}
        </div>
        {Array.from({ length: weeks }, (_, i) => {
          const monday = advance(start, i * 7);
          return (
            <div className="mp-row" key={monday}>
              {Array.from({ length: 7 }, (_, j) => {
                const item = days[i * 7 + j - offset];
                if (!item) return <span className="mp-empty" key={j} aria-hidden="true" />;
                const { day, c } = item;
                const past = day < today;
                const fixed = blocks.filter((b) => b.date === day);
                const tasks = dayWork(ctx.plan, day).filter((a) => names.has(a.taskId));
                const overlap = conflictsOn(ctx.plan, day);
                const issue = overlap || c.shortfall > 0 || c.conflicts > 0;
                const buffer = c.required > c.target;
                const workloadTint = Math.round(19 * Math.min(1, c.required / Math.max(1, c.target)));
                const status = past ? '' : overlap ? 'Overlap' : loadLabel(c);
                const primary = fixed[0];
                const count = new Set([...tasks.map(a => a.taskId), ...c.dueIds]).size;
                const title = local(day).toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                });
                const info = [
                  title,
                  status,
                  minutes(c.required) + ' work, ' + count + ' tasks, ' + c.dueIds.length + ' due',
                  ...fixed.map((b) => displayClock(b.start, ctx.data.settings.clockFormat) + ' ' + b.title),
                  ...tasks.map((a) => names.get(a.taskId) + ', ' + phaseTitle(a.phase)),
                  ...c.dueIds.map((id) => 'Due ' + names.get(id)),
                ]
                  .filter(Boolean)
                  .join(', ');
                return (
                  <button
                    key={day}
                    className="mp-cell"
                    onClick={() => openDay(day)}
                    aria-label={info}
                    title={info}
                    data-selected={day === date}
                    data-past={past}
                    data-off={!c.available}
                    data-tone={past ? 'past' : issue ? 'risk' : buffer ? 'buffer' : 'normal'}
                    style={!past && c.required > 0 ? { '--load-tint': `${workloadTint}%` } as CSSProperties : undefined}
                    aria-current={day === today ? 'date' : undefined}
                  >
                    <span className="mp-top">
                      <span className="mp-date">{local(day).getDate()}</span>
                      {!past && issue && <WarningCircle aria-label={status} />}
                      {primary && <Lock className="mp-lock" aria-label="Commitment" />}
                    </span>
                    <span className="mp-load" aria-hidden="true">{c.required > 0 ? minutes(c.required) : ''}</span>
                    <span className="mp-count" aria-hidden="true">{count > 0 ? count + (count === 1 ? ' task' : ' tasks') : ''}</span>
                    {!past && <span className="mp-status">{status}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="mp-key">
        <span>
          <i />
          Planned work
        </span>
        <span className="plan-due">
          <Lock />
          Commitment
        </span>
        <span className="plan-risk">
          <WarningCircle />
          Conflict
        </span>
      </div>
    </section>
  );
}
