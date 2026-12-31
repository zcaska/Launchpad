import { CalendarBlank, CaretDown, Clock } from '@phosphor-icons/react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { QuickNote } from '../../types';
import { timeHorizon } from '../../utils/planning/horizon';
import type { Context, Capacity } from '../../utils/planning/types';
import { formatEventTime } from '../../utils/textFormatting';
import { formatMinutesToHours as duration } from '../../utils/timeBudget';
import { parseDeadline } from '../../utils/taskDeadline';

export type HorizonProps = {
  ctx: Context;
  budget: Capacity;
  task?: QuickNote;
  focusing?: boolean;
  agenda?: ReactNode;
  featuredMeetingId?: string;
  part?: 'work' | 'agenda';
};

export function focusDuration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return (h ? h + ':' + two(m) : m) + ':' + two(seconds % 60);
}

// Keep the seconds display local to the active session. Planning runs on the
// app's minute clock, which may already be 59 seconds old when focus starts.
function useFocusSeconds(running: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const elapsed = Math.max(0, Date.now() - start);
      setSeconds(Math.floor(elapsed / 1000));
      timer = window.setTimeout(update, 1000 - elapsed % 1000);
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [running]);
  return running ? seconds : 0;
}

export default function TimeHorizon({ ctx, budget, task, focusing, agenda, featuredMeetingId, part }: HorizonProps) {
  const seconds = useFocusSeconds(!!focusing && !!task);
  const startedAt = focusing ? +ctx.now - Math.floor(seconds / 60) * 60000 : undefined;
  const [expanded, setExpanded] = useState(false);
  const { current, next, work } = useMemo(
    () => timeHorizon(ctx, budget, task, startedAt, featuredMeetingId),
    [ctx, budget, task, startedAt, featuredMeetingId],
  );
  const due = task && parseDeadline(task.deadline, ctx.now);
  const dueMinutes = due ? Math.max(0, Math.ceil((+due - +ctx.now) / 60000)) : undefined;
  const deadlineSoon = due && task?.deadline?.includes(':') && +due - +ctx.now <= 86400000;
  // The focus card already shows past-due status. Keep this area for useful
  // session timing, and hide it when it would only repeat that status.
  const showWork = work && (focusing || (deadlineSoon && !work.overdue));
  if (part === 'work' ? !showWork : part === 'agenda' ? !next && !agenda : !showWork && !next && !agenda) return null;
  const clock = (n: number) =>
    formatEventTime(
      (Math.floor(n / 60) % 24) + ':' + String(n % 60).padStart(2, '0'),
      ctx.data.settings.clockFormat,
    );
  let headline = '';
  let detail = '';
  if (showWork && work) {
    if (focusing) {
      headline = work.halfway ? 'Halfway check' : focusDuration(seconds) + ' in focus';
      detail = !work.estimate ? 'Add an estimate' : !work.needed
        ? work.overrun ? duration(work.overrun) + ' over estimate' : 'Estimate reached'
        : 'About ' + duration(work.needed) + ' left';
    } else if (dueMinutes !== undefined) {
      headline = 'Deadline in ' + duration(dueMinutes);
      if (work.needed > dueMinutes) detail = duration(work.needed - dueMinutes) + ' more work than time left';
    }
  }
  const caution = showWork && work && (work.overdue || work.overrun > 0 || (dueMinutes !== undefined && work.needed > dueMinutes));

  return (
    <section className="time-horizon" aria-label="Focus window">
      {part !== 'agenda' && showWork && work && (
        <div className="time-horizon-work" data-caution={caution || undefined}>
          <div className="time-horizon-line" aria-live={focusing && (work.halfway || work.elapsed === work.estimate) ? 'polite' : undefined}>
            <strong>
              <Clock size={17} aria-hidden="true" />
              {headline}
            </strong>
            {detail && <span>{detail}</span>}
          </div>
        </div>
      )}
      {part !== 'work' && next && (
        <div className="time-horizon-event" role="status" aria-atomic="true">
          <CalendarBlank size={17} />
          <span>{next.start <= current ? 'Now · until ' + clock(next.end) : clock(next.start)}</span>
          <b>{next.title}</b>
          {next.start > current && next.start - current <= 10 && <strong>in {next.start - current}m</strong>}
        </div>
      )}
      {part !== 'work' && agenda && <button className="lp-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        Agenda <CaretDown aria-hidden="true" size={16} />
      </button>}
      {expanded && agenda}
    </section>
  );
}
