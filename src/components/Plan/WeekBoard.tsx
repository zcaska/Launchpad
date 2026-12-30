import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { CalendarBlank, CaretDown, DotsSixVertical, Lock, MoonStars, Plus, WarningCircle } from '@phosphor-icons/react';
import { capacity, remaining } from '../../utils/planning/rules';
import { dateKey, type Capacity, type Context } from '../../utils/planning/types';
import { conflictsOn, dayWork, moveTask } from '../../utils/planning/board';
import type { QuickNote } from '../../types';
import { parseDeadline } from '../../utils/taskDeadline';
import './WeekBoard.css';
import { DayStrip } from './DayStrip';
import { planningDate, phaseTitle } from '../../utils/planning/phaseClock';
import { dayBlocks } from '../../utils/planning/phases';

import { minutes, clockRange, loadLabel } from './format';

interface Props {
  ctx: Context;
  date: string;
  days: { day: string; c: Capacity }[];
  suggested: string[];
  select: (date: string) => void;
  timeline: (date: string) => void;
  pick: (taskId: string, day?: string) => void;
  drop: (id: string, date: string | null, before?: string) => void;
  add: () => void;
  browse: (day: string) => void;
}

type Target = { day: string | null; before?: string };
type Drag = { id: string; target?: Target };
function hit(x: number, y: number, id: string): Target | undefined {
  const lane = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-day]');
  if (!lane) return;
  const day = lane.dataset.dropDay || null;
  const before = Array.from(lane.querySelectorAll<HTMLElement>('[data-work]')).find((el) => {
    const rect = el.getBoundingClientRect();
    return el.dataset.work !== id && y < rect.top + rect.height / 2;
  })?.dataset.work;
  return { day, before };
}

export default function WeekBoard({
  ctx,
  date,
  days,
  suggested,
  select,
  timeline,
  pick,
  drop,
  add,
  browse,
}: Props) {
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const [collapsed, collapse] = useState(false);
  const [drag, setDrag] = useState<Drag>();
  const board = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const pointer = useRef<
    | { x: number; y: number; startX: number; startY: number; id: string; moving: boolean; pointerId: number }
    | undefined
  >(undefined);
  const suppress = useRef(false);
  const available = ctx.data.quickNotes.filter((t) => !t.isDone && !t.pendingReflection);
  const tasks = new Map(available.map((t) => [t.id, t]));
  const assigned = new Set(ctx.plan.allocations.map((a) => a.taskId));
  const backlog = available
    .filter((t) => !assigned.has(t.id))
    .sort((a, b) => {
      const rank = (id: string) => (suggested.includes(id) ? suggested.indexOf(id) : Infinity);
      return rank(a.id) - rank(b.id);
    });
  useLayoutEffect(() => {
    if (board.current && board.current.clientWidth < 640) collapse(true);
  }, []);
  useLayoutEffect(() => {
    const el = board.current;
    const day = el?.querySelector<HTMLElement>('[data-chosen=true]');
    if (!el || !day) return;
    const reveal = () => {
      const rect = day.getBoundingClientRect(),
        bounds = el.getBoundingClientRect();
      if (rect.left < bounds.left || rect.right > bounds.right)
        el.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    return () => observer.disconnect();
  }, [date]);
  const preview = useMemo(() => {
    if (!drag) return;
    return new Map(
      days
        .filter((d) => d.day >= today)
        .map(({ day }) => {
          const plan = moveTask(ctx, drag.id, day, drag.target?.day === day ? drag.target.before : undefined);
          return [day, capacity({ ...ctx, plan }, day)];
        }),
    );
  }, [drag?.id, drag?.target?.day, drag?.target?.before, ctx, days, today]);
  function cancel() {
    pointer.current = undefined;
    setDrag(undefined);
  }
  useEffect(() => {
    if (!drag) return;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') cancel();
    }
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    let raf = 0;
    const scroll = () => {
      const p = pointer.current,
        el = board.current;
      if (!p || !el) return;
      const box = el.getBoundingClientRect();
      if (p.y >= box.top && p.y <= box.bottom) {
        const dx = p.x < box.left + 26 ? -9 : p.x > box.right - 26 ? 9 : 0;
        if (dx) el.scrollLeft += dx;
      }
      const main = el.closest('main');
      if (main) {
        const bounds = main.getBoundingClientRect();
        if (p.y < bounds.top + 36) main.scrollTop -= 9;
        if (p.y > bounds.bottom - 60) main.scrollTop += 9;
      }
      const target = hit(p.x, p.y, p.id);
      setDrag((old) =>
        old && (old.target?.day !== target?.day || old.target?.before !== target?.before)
          ? { ...old, target }
          : old,
      );
      raf = requestAnimationFrame(scroll);
    };
    raf = requestAnimationFrame(scroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cancel);
    };
  }, [drag?.id]);
  function move(e: PointerEvent<HTMLButtonElement>) {
    const p = pointer.current;
    if (!p || p.pointerId !== e.pointerId) return;
    p.x = e.clientX;
    p.y = e.clientY;
    if (!p.moving && Math.hypot(p.x - p.startX, p.y - p.startY) < 6) return;
    if (!p.moving) {
      p.moving = true;
      suppress.current = true;
      setDrag({ id: p.id, target: hit(p.x, p.y, p.id) });
    }
    if (ghost.current)
      ghost.current.style.transform =
        'translate(' + Math.min(p.x + 12, window.innerWidth - 170) + 'px,' + (p.y + 12) + 'px)';
  }
  function up(e: PointerEvent<HTMLButtonElement>) {
    const p = pointer.current;
    if (!p || p.pointerId !== e.pointerId) return;
    const target = hit(e.clientX, e.clientY, p.id);
    cancel();
    if (p.moving && target) drop(p.id, target.day, target.before);
  }
  function chip(t: QuickNote, day?: string, locked = false, noSlot = false) {
    const due = parseDeadline(t.deadline, ctx.now);
    const past = !!day && day < today;
    const movable = !past && !locked;
    return (
      <button
        key={t.id}
        type="button"
        className="wb-task"
        data-work={day ? t.id : undefined}
        data-dragging={drag?.id === t.id}
        data-insert={!!day && drag?.target?.day === day && drag?.target?.before === t.id}
        data-movable={movable}
        disabled={past}
        onPointerDown={(e) => {
          suppress.current = false;
          if (!movable || !e.isPrimary || e.button !== 0) return;
          const { clientX: x, clientY: y } = e;
          pointer.current = { x, y, startX: x, startY: y, moving: false, pointerId: e.pointerId, id: t.id };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onClick={(e) => {
          if (!suppress.current || e.detail === 0) pick(t.id, day);
        }}
        title={locked ? 'Locked · Open options' : 'Drag or choose a day'}
      >
        <span className="wb-name">{t.text}</span>
        <span className="wb-meta">
          <i data-priority={t.priority} />
          {!t.durationMinutes && '~'}
          {minutes(remaining(t))}
          {locked ? (
            <Lock aria-label="Locked" />
          ) : (
            movable && (
              <span className="wb-handle">
                <DotsSixVertical weight="bold" />
              </span>
            )
          )}
        </span>
        {day && <span className="wb-phase">{phaseTitle(ctx.plan.allocations.find((a) => a.taskId === t.id)?.phase)}</span>}
        {noSlot && <span className="plan-risk">Check deadline</span>}
        {(
          due && (
            <span className={due < ctx.now ? 'plan-risk' : 'plan-due'}>
              {due < ctx.now
                ? 'Overdue'
                : dateKey(due) === today
                  ? 'Due today'
                  : 'Due ' + due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
            </span>
          )
        )}
      </button>
    );
  }
  return (
    <>
      {available.length > 0 && <section
        className="wb-backlog"
        aria-label="Backlog"
        data-drop-day=""
        data-hover={drag?.target?.day === null}
      >
        <div className="plan-between">
          <button aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
            <CaretDown />
            Backlog <span>{backlog.length}</span>
          </button>
          <div className="plan-flex">
            {drag && <span role="status">Drop to unplan</span>}
            <button onClick={add}>
              <Plus />
              New task
            </button>
          </div>
        </div>
        {!collapsed && backlog.length > 0 && <div className="wb-tray">{backlog.map((t) => chip(t))}</div>}
      </section>}
      <div className="wb-scroll" ref={board} aria-label="Weekly workload" role="region">
        <div className="wb-grid">
          {days.map(({ day, c }) => {
            const past = day < today;
            const shown = preview?.get(day) ?? c;
            const d = new Date(day + 'T12:00:00');
            const events = dayBlocks(ctx, day);
            const work = dayWork(ctx.plan, day);
            const conflict = conflictsOn(ctx.plan, day);
            const over = shown.shortfall > 0 || shown.conflicts > 0 || shown.unscheduledIds.length > 0;
            const status = past ? 'Past' : conflict ? 'Overlap' : loadLabel(shown);
            const off = !past && !shown.available && !shown.required && !shown.conflicts;
            const title = d.toLocaleDateString(undefined, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            });
            return (
              <section
                key={day}
                aria-label={title}
                className="wb-day"
                data-past={past}
                data-off={off}
                data-load={over || conflict ? 'risk' : shown.required > shown.target ? 'buffer' : 'normal'}
                data-chosen={date === day}
                data-hover={drag?.target?.day === day}
                data-drop-day={past ? undefined : day}
              >
                <button
                  className="wb-dayhead"
                  title={
                    past
                      ? title
                      : minutes(shown.required) +
                        ' needed · ' +
                        minutes(shown.target) +
                        ' target · ' +
                        minutes(shown.available) +
                        ' available'
                  }
                  aria-pressed={day === date}
                  aria-label={
                    title +
                    ', ' +
                    status +
                    (past
                      ? ''
                      : ', ' + minutes(shown.available) + ' available, ' + minutes(shown.target) + ' target')
                  }
                  onClick={() => select(day)}
                >
                  <span className="wb-date-dial" aria-hidden="true">
                    <b>{d.getDate()}</b>
                  </span>
                  <span className="wb-dayname">
                    {day === today ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'long' })}
                  </span>
                  {!past && !off && <small>{minutes(shown.available)} available</small>}
                  <span className="wb-status">{off && <MoonStars weight="duotone" />}{status}</span>
                </button>
                <button
                  className="wb-open"
                  aria-label={'Plan phases for ' + title}
                  onClick={() => timeline(day)}
                >
                  {!past && (!off || events.length > 0) && <DayStrip
                    schedule={ctx.data.settings.daySchedule}
                    format={ctx.data.settings.clockFormat}
                    events={events}
                    budget={shown}
                    now={day === today ? ctx.now : undefined}
                  />}
                  <span className="wb-timeline"><CalendarBlank />Day plan</span>
                </button>
                {events.length > 0 && <button className="wb-events" onClick={() => timeline(day)}>
                  {events.map(b => (
                    <span className="wb-event" key={b.id}>
                      <span><Lock />{clockRange(b.start, b.end, ctx.data.settings.clockFormat)}</span>
                      <span>{b.title}</span>
                    </span>
                  ))}
                </button>}
                {work.map((a) => {
                  const t = tasks.get(a.taskId);
                  return t && chip(t, day, a.locked, c.unscheduledIds.includes(t.id));
                })}
                {!past && !!c.reserved && (
                  <button className="wb-reserved" onClick={() => timeline(day)}>
                    <WarningCircle />
                    {minutes(c.reserved)} due
                  </button>
                )}
                {!past && (
                  <button
                    className="wb-add"
                    data-insert={drag?.target?.day === day && !drag.target.before}
                    aria-label={'Add task to ' + title}
                    onClick={() => browse(day)}
                  >
                    <Plus />
                    {work.length === 0 && !off && <span>Add task</span>}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
      <div className="wb-ghost" ref={ghost} hidden={!drag}>
        {drag && tasks.get(drag.id)?.text}
      </div>
    </>
  );
}
