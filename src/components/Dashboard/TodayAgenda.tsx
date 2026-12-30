import { CalendarBlank, WarningCircle } from '@phosphor-icons/react';
import { planningMinute } from '../../utils/planning/phaseClock';
import { remainingMeetings } from '../../utils/planning/horizon';
import type { Capacity, Context } from '../../utils/planning/types';
import { formatEventTime } from '../../utils/textFormatting';
import { clock } from '../Plan/format';
import { calendarExport } from '../../utils/planning/calendarExport';

function downloadMeetings(meetings: ReturnType<typeof remainingMeetings>) {
  const data = calendarExport(meetings, new Date());
  const url = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'levier-' + meetings[0].date + '.ics';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TodayAgenda({
  ctx,
  onPlan,
}: {
  ctx: Context;
  budget: Capacity;
  onPlan?: () => void;
}) {
  const current = planningMinute(ctx.now, ctx.data.settings.daySchedule);
  const time = (n: number) => formatEventTime(clock(n % 1440), ctx.data.settings.clockFormat);
  const meetings = remainingMeetings(ctx);
  const upcoming = meetings.filter((b) => b.start > current);
  const items = meetings;
  if (!items.length) return null;
  return (
    <section className="lp-agenda" aria-label="Today's agenda">
      <div className="lp-section-title">
        <h3>Today’s agenda</h3>
        {onPlan && (
          <button className="lp-link" onClick={onPlan}>
            Open day
          </button>
        )}
      </div>
      <ol>
        {items.map((item) => {
          const overlap =
            meetings.some((b) => b.id !== item.id && b.start < item.end && b.end > item.start);
          return (
            <li key={item.id} data-fixed>
              <time>
                {time(item.start)} – {time(item.end)}
              </time>
              <span>
                <CalendarBlank aria-label="Commitment" />
                <strong>{item.title}</strong>
                {overlap && <WarningCircle aria-label="Overlapping meetings" />}
              </span>
              <small>
                {item.start <= current ? 'Now' : item.start - current <= 10 ? 'In ' + (item.start - current) + 'm' : 'Fixed'}
              </small>
            </li>
          );
        })}
      </ol>
      {upcoming.length > 0 && (
        <details>
          <summary>Calendar reminders</summary>
          <p>
            Levier shows reminders while open. Import today’s upcoming commitments into your calendar and
            check its 10-minute alerts. Later edits won’t sync.
          </p>
          <button className="lp-link" onClick={() => downloadMeetings(upcoming)}>
            Download calendar (.ics)
          </button>
        </details>
      )}
    </section>
  );
}
