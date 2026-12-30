import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CalendarPlus,
  Check,
  Lock,
  PencilSimple,
  SlidersHorizontal,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  dateKey,
  type Capacity,
  type Context,
  type FixedBlock,
  type Planning,
} from '../../utils/planning/types';
import { minutes as duration, clock, clockRange, displayClock } from './format';
import { planningDate, planningMinute } from '../../utils/planning/phaseClock';
import './DayTimeline.css';
import { openIntervals } from './DayStrip';
import { dayBlocks } from '../../utils/planning/phases';
import { advance } from '../../utils/planning/period';

type Props = {
  ctx: Context;
  date: string;
  budget: Capacity;
  onChange: (plan: Planning) => void;
  onTime: () => void;
  startAdding?: boolean;
  onOptions?: (id: string) => void;
};
type Interval = { start: number; end: number };

const minute = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};
const overlaps = (a: Interval, b: Interval) => a.start < b.end && a.end > b.start;

function BlockEditor({
  block,
  ctx,
  finish,
  onChange,
}: Pick<Props, 'ctx' | 'onChange'> & {
  block: FixedBlock;
  finish: (message?: string) => void;
}) {
  const [title, setTitle] = useState(block.title);
  const [date, setDate] = useState(block.date);
  const [from, setFrom] = useState(clock(block.start));
  const [to, setTo] = useState(clock(block.end % 1440));
  const start = minute(from);
  const end = to === '00:00' ? 1440 : minute(to);
  const blocks = ctx.plan.blocks ?? [];
  const today = dateKey(ctx.now);
  const elapsed = date < today || (date === today && end <= ctx.now.getHours() * 60 + ctx.now.getMinutes());
  const error =
    !from || !to || !date
      ? 'Enter a date and both times.'
      : end <= start
        ? 'End after the start time.'
        : elapsed
          ? 'Choose a time that has not finished yet.'
          : title && !title.trim()
            ? 'Enter a commitment name.'
            : '';
  const collisions = blocks.filter(
    (other) => other.id !== block.id && other.date === date && overlaps({ start, end }, other),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (error || !title.trim()) return;
    const next = { id: block.id || crypto.randomUUID(), title: title.trim(), date, start, end };
    onChange({
      ...ctx.plan,
      blocks: block.id ? blocks.map((b) => (b.id === block.id ? next : b)) : [...blocks, next],
    });
    finish('Draft updated · ' + next.title + ' · ' + date + ' · ' + clockRange(next.start, end, ctx.data.settings.clockFormat));
  };
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
  }, []);
  return (
    <form className="day-editor" onSubmit={submit}>
      <label>
        Commitment
        <input
          ref={field}
          required
          value={title}
          placeholder="Interview"
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Date
        <input required type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="day-times">
        <label>
          Start
          <input required type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          End
          <input required type="time" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <div role="status">
        {error ? (
          <p className="plan-risk">{error}</p>
        ) : (
          <>
            <p>
              {duration(end - start)}
              {end === 1440 ? ' · Ends at midnight' : ''}
            </p>
            {collisions.length > 0 && (
              <p className="plan-risk">Overlaps {collisions.map((b) => b.title).join(', ')}</p>
            )}
          </>
        )}
      </div>
      <div className="plan-between plan-wrap">
        {block.id && (
          <button
            type="button"
            className="plan-risk"
            onClick={() => {
              onChange({ ...ctx.plan, blocks: blocks.filter((b) => b.id !== block.id) });
              finish('Removed from draft · ' + block.title);
            }}
          >
            Remove
          </button>
        )}
        <button type="button" onClick={() => finish()}>
          Cancel
        </button>
        <button type="submit" className="plan-primary" disabled={!!error || !title.trim()}>
          <Check />
          {collisions.length ? 'Keep overlap' : block.id ? 'Update draft' : 'Add to draft'}
        </button>
      </div>
    </form>
  );
}

export default function DayTimeline({ ctx, date, budget, onChange, onTime, startAdding }: Props) {
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const now = planningMinute(ctx.now, ctx.data.settings.daySchedule);
  const blocks = dayBlocks(ctx, date);
  const open = openIntervals({ ...budget, slots: [] });
  const first = open.find((gap) => gap.end - gap.start >= 60) ?? open[0];
  const start = first?.start ?? Math.max(ctx.data.settings.daySchedule.startHour * 60, date === today ? now : 0);
  const blank = { id: '', title: '', date: start >= 1440 ? advance(date, 1) : date, start: start % 1440, end: Math.min(start % 1440 + 60, first?.end ? (first.end > 1440 && start >= 1440 ? first.end - 1440 : first.end) : 1440, 1440) };
  const [editing, setEditing] = useState<FixedBlock | undefined>(() => startAdding && date >= today ? blank : undefined);
  const [notice, setNotice] = useState('');
  const add = useRef<HTMLButtonElement>(null);
  const finish = (message = '') => {
    setEditing(undefined);
    setNotice(message);
    requestAnimationFrame(() => add.current?.focus());
  };
  if (editing) return <BlockEditor block={editing} ctx={ctx} onChange={onChange} finish={finish} />;
  return (
    <section className="day-timeline" aria-label="Fixed commitments">
      <div className="plan-between plan-wrap">
        <h2>Commitments</h2>
        {date >= today && <div className="plan-flex">
          <button ref={add} onClick={() => setEditing(blank)}><CalendarPlus />Add</button>
          <button aria-label="Time settings" title="Time settings" onClick={onTime}><SlidersHorizontal /></button>
        </div>}
      </div>
      <div role="status">{notice && <p>{notice}</p>}</div>
      {!blocks.length && <p className="day-empty">No fixed commitments.</p>}
      <ol>
        {blocks.map((item) => {
          const elapsed = date < today || (date === today && item.end <= now);
          const conflict = blocks.some((b) => b.id !== item.id && overlaps(b, item));
          return <li key={item.id} data-kind="fixed">
            <span className="day-range">{displayClock(item.start, ctx.data.settings.clockFormat)}<span>–</span>{displayClock(item.end, ctx.data.settings.clockFormat)}</span>
            <div><strong>{item.title}</strong><small><Lock size={14} />Fixed{elapsed ? ' · Finished' : date === today && item.start <= now ? ' · Now' : ''}</small>
              {conflict && <small className="plan-risk"><WarningCircle size={15} />Overlapping commitment</small>}
            </div>
            {!elapsed && <button aria-label={'Edit ' + item.title} onClick={() => setEditing((ctx.plan.blocks ?? []).find((block) => block.id === item.id))}><PencilSimple /></button>}
          </li>;
        })}
      </ol>
    </section>
  );
}
