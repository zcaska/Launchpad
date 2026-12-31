import { useMemo, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUp,
  ArrowDown,
  ArrowRight,
  CalendarDots,
  CalendarPlus,
  CaretLeft,
  CaretRight,
  Check,
  Clock,
  Lock,
  LockOpen,
  Plus,
  SlidersHorizontal,
  X,
  WarningCircle,
  MagnifyingGlass,
} from '@phosphor-icons/react';
import type { QuickNote } from '../../types';
import {
  dateKey,
  type Allocation,
  type Context,
  type Planning,
  type Phase,
  type Proposal,
} from '../../utils/planning/types';
import {
  capacity,
  distribute,
  relieve,
  remaining,
  suggest,
  periodCapacity,
} from '../../utils/planning/rules';
import { parseDeadline } from '../../utils/taskDeadline';
import './PlanScreen.css';
import DayTimeline from './DayTimeline';
import DayView from './DayView';
import MonthView from './MonthView';
import { local, advance, periodDates, shiftPeriod, type PlanView } from '../../utils/planning/period';
import TimeHorizon from './TimeHorizon';
import WeekBoard from './WeekBoard';
import { minutes, clockRange, loadLabel, displayClock } from './format';
import { changedBlocks, moveTask, reviewDays } from '../../utils/planning/board';
import { reviewRisks } from '../../utils/planning/reviewRisks';
import { carriedDays } from '../../utils/planning/session';
import { placementCheck, type ScheduleConflict } from '../../utils/planning/conflict';
import { BudgetDecision } from '../Tasks/BudgetDecision';
import { planningDate, phaseTitle } from '../../utils/planning/phaseClock';
import { recommendPhase } from '../../utils/planning/rules';
import { phaseSummary } from '../../utils/planning/phases';
import PhaseChoice, { phases } from './PhaseChoice';
import { monthSummary } from '../../utils/planning/monthSummary';

type Props = {
  ctx: Context;
  accepted: Planning;
  dirty: boolean;
  message: string;
  error: string;
  canUndo: boolean;
  previewOnly?: boolean;
  onChange: (plan: Planning, excluded?: string[]) => void;
  onAccept: () => void;
  onCancel: () => void;
  onUndo: () => void;
  onRefresh: () => void;
  onEdit: (task: QuickNote) => void;
  onAdd: (date: string) => void;
  initialView?: PlanView;
};
const label = (key: string) => local(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const weekday = (key: string) => local(key).toLocaleDateString(undefined, { weekday: 'short' });
const same = (a: Allocation, b?: Allocation) =>
  a.date === b?.date && a.order === b.order && a.locked === b.locked && a.phase === b.phase;

function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="plan-sheet"
      ref={dialog}
      aria-labelledby="plan-dialog-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <header className="plan-between">
          <h2 id="plan-dialog-title">{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

function TaskInfo({ task, ctx }: { task: QuickNote; ctx: Context }) {
  const due = parseDeadline(task.deadline, ctx.now);
  const priority = task.priority ?? 'medium';
  const late = due && due < ctx.now;
  return (
    <span className="plan-info">
      <strong>{task.text}</strong>
      <span className="plan-meta">
        <span>
          <i data-priority={priority} title={priority + ' priority'} />
          <span className="sr-only">{priority} priority</span>
          {task.durationMinutes ? '' : '~'}
          {minutes(remaining(task))}
        </span>
        {due && (
          <span className={late ? 'plan-risk' : 'plan-due'}>
            {late ? 'Overdue' : 'Due ' + (dateKey(due) === dateKey(ctx.now) ? 'today' : label(dateKey(due)))}
            {!late &&
              task.deadline?.includes(':') &&
              ' ' + displayClock(due.getHours() * 60 + due.getMinutes(), ctx.data.settings.clockFormat)}
          </span>
        )}
        {ctx.protectedIds.includes(task.id) && <span>Protected</span>}
      </span>
    </span>
  );
}

type Panel = 'event' | 'pick' | 'time' | 'tasks' | 'auto' | 'review' | 'options' | 'issues' | 'leftover';
export default function PlanScreen({
  ctx,
  accepted,
  dirty,
  message,
  error,
  canUndo,
  previewOnly,
  onChange,
  onAccept,
  onCancel,
  onUndo,
  onRefresh,
  onEdit,
  onAdd,
  initialView = 'day',
}: Props) {
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const [chosen, setDate] = useState<string>();
  const date = chosen ?? today;
  const [view, setView] = useState<PlanView>(initialView);
  const preferredDay = useRef<number | undefined>(undefined);
  const [monthWeek, setMonthWeek] = useState<string>();
  const origin = monthWeek && monthWeek > today && date >= monthWeek ? monthWeek : today;
  const week = useMemo(() => periodDates(date, 'week', origin), [date, origin]);
  const visible = useMemo(() => view === 'week' ? week : periodDates(date, view), [date, view, week]);
  const future = visible.filter((d) => d >= today);
  const weekAhead = week.filter((d) => d >= today);
  const title =
    view === 'month'
      ? local(date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : view === 'week'
        ? label(week[0]) + ' – ' + label(week[week.length - 1])
        : weekday(date) + ', ' + label(date);
  const editable = date >= today;
  const [panel, setPanel] = useState<Panel>();
  const [active, setActive] = useState('');
  const [pickedPhase, setPickedPhase] = useState<Phase>();
  const [placementDate, setPlacementDate] = useState<string>();
  const targetDate = placementDate ?? (date < today ? today : date);
  const [custom, setCustom] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [proposal, setProposal] = useState<Proposal>();
  const [prior, setPrior] = useState<Planning>();
  const [notice, setNotice] = useState('');
  const [pendingMove, setPendingMove] = useState<{
    id: string; target: string; before?: string; phase?: Phase | ''; conflict: ScheduleConflict; alternative?: string;
  }>();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const { plan } = ctx;
  const tasks = ctx.data.quickNotes.filter((t) => !t.isDone && !t.pendingReflection);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const allocated = new Map(plan.allocations.map((a) => [a.taskId, a]));
  const original = new Map(accepted.allocations.map((a) => [a.taskId, a]));
  const placements = plan.allocations
    .filter((a) => a.date === date && byId.has(a.taskId))
    .sort((a, b) => a.order - b.order);
  const days = useMemo(() => periodCapacity(ctx, visible), [ctx, visible]);
  const budget = days.find((d) => d.day === date)!.c;
  const weekStats = view === 'week' ? days.reduce((sum, { day, c }) => {
    if (day < today) return sum;
    return {
      planned: sum.planned + c.planned,
      dueOutsidePlan: sum.dueOutsidePlan + c.reserved,
      available: sum.available + c.available,
    };
  }, { planned: 0, dueOutsidePlan: 0, available: 0 }) : undefined;
  const month = view === 'month' ? monthSummary(ctx, days) : undefined;
  const needsAttention =
    budget.reserved > 0 ||
    budget.warnings.length > 0 ||
    budget.conflicts > 0 ||
    budget.required > budget.target;
  const eventDay = editable ? date : future[0];
  const phaseTasks = phaseSummary(ctx, date, budget);
  const nextTask = phaseTasks.find((p) => p.active)?.tasks[0] ?? placements.filter((a) => !a.phase).map((a) => byId.get(a.taskId))[0];
  const suggestions = useMemo(
    () => (view === 'week' ? suggest(ctx, date, 4).filter((s) => s.fits) : []),
    [ctx, date, view],
  );
  const rollover = accepted.allocations.filter(
    (a) =>
      a.date < today &&
      byId.has(a.taskId) &&
      !plan.dismissed.includes(a.taskId + '@' + a.date) &&
      (allocated.get(a.taskId)?.date ?? today) < today,
  );
  const changes = plan.allocations.filter((a) => !same(a, original.get(a.taskId)));
  const removed = accepted.allocations.filter((a) => !allocated.has(a.taskId));
  const blockChanges = changedBlocks(plan, accepted);
  const reviews = useMemo(() => (dirty ? reviewDays(ctx, accepted) : []), [dirty, ctx, accepted]);
  const risky = reviews.filter((r) => r.risk);
  const criticalRisks = useMemo(
    () => (panel === 'review' ? reviewRisks(ctx, proposal?.unplaced) : []),
    [ctx, panel, proposal],
  );
  const current = allocated.get(active);
  const task = byId.get(active);
  const taskDue = task && parseDeadline(task.deadline, ctx.now);
  const shown = new Set(criticalRisks.map((risk) => risk.task.id));
  const skipped = Object.entries(proposal?.unplaced ?? {}).filter(([id]) => !shown.has(id));
  function close() {
    setPanel(undefined);
    setSearch('');
    setCustom(false);
    setSelected([]);
    setPickedPhase(undefined);
  }
  function navigate(direction: number) {
    if (view === 'month') preferredDay.current ??= local(date).getDate();
    const next = shiftPeriod(date, view, direction, preferredDay.current);
    setDate(next === today ? undefined : next);
    setNotice('');
  }
  function display(next: PlanView, day = date) {
    choose(day);
    setView(next);
    heading.current?.closest('main')?.scrollTo({ top: 0 });
  }
  function choose(day: string) {
    preferredDay.current = undefined;
    if (day === today) setMonthWeek(undefined);
    setDate(day === today ? undefined : day);
    setNotice('');
  }
  function change(next: Planning, excluded = ctx.excluded) {
    setProposal(undefined);
    setPrior(undefined);
    setNotice('');
    onChange(next, excluded);
  }
  function update(allocations: Allocation[]) {
    change({ ...plan, allocations });
  }
  function drop(id: string, target: string | null, before?: string, confirmed = false, phase?: Phase | '') {
    if (target && !phase && !allocated.get(id)?.phase) {
      setActive(id);
      setPlacementDate(target);
      setPickedPhase(undefined);
      setPanel('pick');
      return;
    }
    let next = moveTask(ctx, id, target, before);
    if (target && phase !== undefined && next !== plan) next = { ...next, allocations: next.allocations.map((a) => a.taskId === id ? { ...a, phase: phase || undefined } : a) };
    setPendingMove(undefined);
    if (next === plan) return;
    const moving = byId.get(id);
    if (target && moving && !confirmed) {
      const check = placementCheck(ctx, moving, next, target);
      if (check) {
        setPendingMove({ id, target, before, phase, ...check });
        return;
      }
    }
    change(
      next,
      ctx.excluded.filter((x) => x !== id),
    );
    if (target) choose(target);
    close();
  }
  function place(id: string, target = date, phase: Phase | '' = pickedPhase ?? '') {
    drop(id, target, undefined, false, phase);
  }
  function beginPlacement(id: string) {
    setActive(id);
    setPlacementDate(undefined);
    setPickedPhase(allocated.get(id)?.phase);
    setPanel('pick');
  }
  function updateTimeline(next: Planning) {
    const edited = changedBlocks(next, plan).find((b) => b.after)?.after;
    if (edited) choose(edited.date);
    change(next);
  }

  function rebalance(day: string) {
    stage(
      relieve(
        ctx,
        day,
        Array.from({ length: 7 }, (_, i) => advance(day, i + 1)),
      ),
    );
  }
  function reorder(direction: number) {
    const ordered = [...placements];
    const index = ordered.findIndex((a) => a.taskId === active);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= ordered.length) return;
    [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
    update([
      ...plan.allocations.filter((a) => !ordered.includes(a)),
      ...ordered.map((a, order) => ({ ...a, order })),
    ]);
  }
  function stage(result: Proposal) {
    close();
    setPrior(plan);
    setProposal(result);
    const additions = result.allocations.filter((a) => !same(a, allocated.get(a.taskId)));
    if (!additions.length) {
      if (Object.keys(result.unplaced).length) {
        setNotice('');
        setPanel('review');
      } else setNotice('No new tasks to plan.');
      return;
    }
    onChange({ ...plan, allocations: result.allocations });
    setNotice('');
    setPanel('review');
  }
  const dismiss = (a: Allocation, remove: boolean) =>
    change({
      ...plan,
      dismissed: [...plan.dismissed, a.taskId + '@' + a.date],
      allocations: remove ? plan.allocations.filter((b) => b.taskId !== a.taskId) : plan.allocations,
    });
  const create = () => {
    close();
    onAdd(editable ? date : today);
  };
  const browse = () => setPanel('tasks');
  const candidates = tasks.filter(
    (t) => !ctx.excluded.includes(t.id) && t.text.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const auto = (dates: string[]) => stage(distribute(ctx, dates, selected.length ? selected : undefined));
  const save = (
    <button
      className="plan-primary"
      disabled={!!error}
      onClick={() => {
        close();
        if (risky.length && panel !== 'review') setPanel('review');
        else onAccept();
      }}
    >
      <Check />
      {panel === 'review' && (risky.length || criticalRisks.length)
        ? 'Finalize despite risks'
        : 'Finalize plan'}
    </button>
  );
  const discard = (
    <button
      onClick={() => {
        close();
        setProposal(undefined);
        setNotice('');
        onCancel();
      }}
    >
      Discard
    </button>
  );
  const notPlaced = skipped.length > 0 && (
    <details>
      <summary>{skipped.length} unscheduled</summary>
      {skipped.map(([id, why]) => (
        <p key={id}>
          <strong>{byId.get(id)?.text}</strong> {why}
        </p>
      ))}
    </details>
  );
  return (
    <main className="plan-screen" aria-label="Plan your work">
      <div className="plan-inner">
        <header className="plan-between plan-title">
          <h1 ref={heading} tabIndex={-1}>
            Plan
          </h1>
          <div className="plan-views" role="group" aria-label="Planning view">
            {(['day', 'week', 'month'] as const).map((v) => (
              <button key={v} aria-pressed={view === v} onClick={() => display(v)}>
                {v[0].toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
          <div className="plan-flex plan-tools">
            {dirty && <button onClick={() => setPanel('review')}>Review draft</button>}
            <button
              disabled={!eventDay}
              onClick={() => {
                choose(eventDay);
                setPanel('event');
              }}
              aria-label="Add commitment"
              title="Add commitment"
            >
              <CalendarPlus />
              <span>Commitment</span>
            </button>
            {!!tasks.length && (
              <button
                disabled={!future.length}
                onClick={() => setPanel('auto')}
              >
                <CalendarDots aria-hidden="true" />
                <span>Auto-plan</span>
              </button>
            )}
          </div>
        </header>
        <nav className="plan-between wb-nav" data-view={view} aria-label={view + ' navigation'}>
          <div className="plan-flex wb-period">
            <button aria-label={'Previous ' + view} onClick={() => navigate(-1)}>
              <CaretLeft />
            </button>
            <h2 aria-live="polite">{title}</h2>
            <button aria-label={'Next ' + view} onClick={() => navigate(1)}>
              <CaretRight />
            </button>
            <button onClick={() => choose(today)}>Today</button>
          </div>
          {month ? <div className="wb-total" aria-label="Month progress">
            <span title="Tasks completed in this month through today">Completed <b>{month.completedTasks} tasks</b></span>
            <span title="Reported actual time on tasks completed this month. Includes all work reported at completion.">Recorded work <b>{minutes(month.actual)}</b>{month.missingActual > 0 && <small>{month.missingActual} without recorded time</small>}</span>
            <span>Pending <b>{minutes(month.pending)}</b></span>
            <span title="Remaining working hours after fixed commitments and availability limits">Available <b>{minutes(month.available)}</b></span>
          </div> : future.length > 0 && (
            weekStats ? <div className="wb-total" aria-label="Remaining week">
              <span>Planned <b>{minutes(weekStats.planned)}</b></span>
              <span>Due outside plan <b>{minutes(weekStats.dueOutsidePlan)}</b></span>
              <span>Available <b>{minutes(weekStats.available)}</b></span>
            </div> : <div className="wb-total" aria-label="Day workload" data-over={budget.required > budget.target}>
              <span>Needed <b>{minutes(budget.required)}</b></span>
              <span>Target <b>{minutes(budget.target)}</b></span>
              <span>Available <b>{minutes(budget.available)}</b></span>
            </div>
          )}
        </nav>
        {error && (
          <div className="plan-between plan-risk" role="alert">
            {error}
            <button onClick={onRefresh}>Refresh</button>
          </div>
        )}
        {notice && (
          <div className="plan-notice" role="status">
            {notice}
          </div>
        )}
        {(message || canUndo) && (
          <div className="plan-flex plan-wrap" role="status">
            <p>{message}</p>
            {canUndo && <button onClick={onUndo}>Undo</button>}
          </div>
        )}
        {rollover.length > 0 && (
          <button onClick={() => setPanel('leftover')}>
            <Clock />
            Still open · {rollover.length} from earlier days <ArrowRight />
          </button>
        )}

        {view === 'week' && date === today && (
          <div className="wb-live">
            {nextTask && <strong>{nextTask.text}</strong>}
            <TimeHorizon ctx={ctx} budget={budget} task={nextTask} />
          </div>
        )}
        {view === 'month' ? (
          <MonthView
            ctx={ctx}
            date={date}
            days={days}
            openDay={(d) => display('day', d)}
            openWeek={(d) => {
              display('week', d);
              setMonthWeek(d);
            }}
          />
        ) : view === 'day' ? (
          <DayView
            key={date}
            ctx={ctx}
            date={date}
            budget={budget}
            onChange={updateTimeline}
            onTime={() => setPanel('time')}
            onBrowse={browse}
            onOptions={(id) => {
              setActive(id);
              setPanel('options');
            }}
            onAdd={create}
            onPlace={beginPlacement}
          />
        ) : (
          <WeekBoard
            ctx={ctx}
            date={date}
            days={days}
            suggested={suggestions.map((s) => s.task.id)}
            select={choose}
            timeline={(d) => display('day', d)}
            drop={drop}
            add={create}
            browse={(day) => {
              choose(day);
              if (!tasks.length && !ctx.excluded.length) onAdd(day);
              else browse();
            }}
            pick={(id, d) => {
              setActive(id);
              if (d) choose(d);
              if (d) setPanel('options');
              else beginPlacement(id);
            }}
          />
        )}
        {editable && (view === 'week' || (view === 'day' && needsAttention)) && (
          <section className="wb-summary">
            <div className="plan-between plan-wrap">
              {view === 'week' && (
                <div>
                  <h2>{date === today ? 'Today' : weekday(date) + ', ' + label(date)}</h2>
                  <p>
                    {minutes(budget.planned)} planned · {minutes(budget.target)} target ·{' '}
                    {minutes(budget.available)} available
                  </p>
                </div>
              )}
              <div className="plan-flex plan-wrap">
                {needsAttention && (
                  <button
                    className={budget.shortfall || budget.conflicts ? 'plan-risk' : 'plan-due'}
                    onClick={() => setPanel('issues')}
                  >
                    <WarningCircle />
                    {budget.reserved
                      ? minutes(budget.reserved) + ' due outside plan'
                      : budget.required > budget.target || budget.conflicts
                        ? loadLabel(budget)
                        : 'Check estimates'}
                  </button>
                )}
                {(budget.required > budget.target || budget.conflicts > 0) && (
                  <button onClick={() => rebalance(date)}>Rebalance</button>
                )}
                {view === 'week' && (
                  <>
                    <button onClick={() => display('day', date)}>
                      Open day <CaretRight />
                    </button>
                    <button aria-label="Time settings" onClick={() => setPanel('time')}>
                      <SlidersHorizontal />
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>
        )}
      </div>
      {panel === 'event' && (
        <Sheet title={weekday(date) + ', ' + label(date)} close={close}>
          <DayTimeline
            ctx={ctx}
            date={date}
            budget={budget}
            onChange={updateTimeline}
            onTime={() => setPanel('time')}
            startAdding
          />
        </Sheet>
      )}
      {panel === 'pick' && task && (
        <Sheet title="Place task" close={close}>
          <TaskInfo task={task} ctx={ctx} />
          <PhaseChoice value={pickedPhase} onChange={setPickedPhase} label="Phase" />
          {(() => {
            const recommended = targetDate >= today
              ? recommendPhase(ctx, targetDate, task, targetDate === date ? budget : capacity(ctx, targetDate))
              : undefined;
            return recommended && recommended !== pickedPhase ? <button className="plan-soft" onClick={() => setPickedPhase(recommended)}>Use suggested {phaseTitle(recommended)}</button> : null;
          })()}
          <form className="plan-flex plan-wrap" onSubmit={(event) => { event.preventDefault(); if (pickedPhase) place(active, String(new FormData(event.currentTarget).get('target'))); }}>
            <label>Planned date<input required name="target" type="date" min={today} value={targetDate}
              onChange={event => setPlacementDate(event.target.value)} /></label>
            <button type="submit" className="plan-primary" disabled={!pickedPhase}>{current ? 'Move task' : 'Add task'}</button>
          </form>
          <p>{pickedPhase ? 'Or choose a day for ' + phaseTitle(pickedPhase) + '.' : 'Choose a phase to plan this task.'}</p>
          <div className="plan-list">
            {weekAhead.map((d) => {
              const proposed = moveTask(ctx, active, d);
              const c = capacity({ ...ctx, plan: { ...proposed, allocations: proposed.allocations.map((a) => a.taskId === active ? { ...a, phase: pickedPhase } : a) } }, d);
                const late = taskDue && d > planningDate(taskDue, ctx.data.settings.daySchedule);
                const missesCutoff = taskDue && d === planningDate(taskDue, ctx.data.settings.daySchedule) && c.unscheduledIds.includes(active);
              return (
                <button className="wb-pick" key={d} disabled={!pickedPhase} onClick={() => place(active, d)}>
                  {weekday(d)}, {label(d)}{' '}
                  <span
                    className={
                      c.conflicts || c.shortfall ? 'plan-risk' : c.required > c.target ? 'plan-due' : ''
                    }
                  >
                      {late ? 'After deadline' : missesCutoff ? 'No time before deadline' : loadLabel(c)}
                  </span>
                </button>
              );
            })}
            {!weekAhead.length && <p>Choose this week or a future week.</p>}
          </div>
          <button
            onClick={() => {
              close();
              onEdit(task);
            }}
          >
            Edit task
          </button>
        </Sheet>
      )}
      {panel === 'time' && (
        <Sheet title={'Time for ' + label(date)} close={close}>
          <label>
            Available minutes
            <input
              type="number"
              min="0"
              max="1440"
              placeholder={String(budget.available)}
              value={plan.availability[date] ?? ''}
              onChange={(e) => {
                const availability = { ...plan.availability };
                if (e.target.value === '') delete availability[date];
                else availability[date] = Math.max(0, Math.min(1440, Math.round(Number(e.target.value))));
                change({ ...plan, availability });
              }}
            />
          </label>
          {plan.availability[date] !== undefined && (
            <button
              onClick={() => {
                const availability = { ...plan.availability };
                delete availability[date];
                change({ ...plan, availability });
              }}
            >
              Use work hours
            </button>
          )}
          <label>
            Daily buffer · {plan.buffer}%
            <input
              type="range"
              min={0}
              max={80}
              step={5}
              value={plan.buffer}
              onChange={(e) => change({ ...plan, buffer: Number(e.target.value) })}
            />
          </label>
          <p>
            Auto-plan can use {minutes(budget.target)} of {minutes(budget.available)}.
          </p>
          <button className="plan-primary" onClick={close}>
            Done
          </button>
        </Sheet>
      )}
      {panel === 'issues' && (
        <Sheet title="Time check" close={close}>
          <p>
            {minutes(budget.required)} needed · {minutes(budget.available)} available
          </p>
          {budget.dueIds.length > 0 && <h3>Due outside the plan</h3>}
          {budget.dueIds.map((id) => {
            const t = byId.get(id);
            const other = allocated.get(id);
            return (
              t && (
                <div key={id} className="plan-row">
                  <TaskInfo task={t} ctx={ctx} />
                  {!other ? (
                    <button onClick={() => beginPlacement(id)}>Add</button>
                  ) : (
                    <button
                      onClick={() => {
                        choose(other.date);
                        close();
                      }}
                    >
                      {label(other.date)}
                    </button>
                  )}
                </div>
              )
            );
          })}
          {budget.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
          <button onClick={() => setPanel('time')}>
            <SlidersHorizontal />
            Time settings
          </button>
        </Sheet>
      )}
      {panel === 'options' && current && task && (
        <Sheet title="Task options" close={close}>
          <TaskInfo task={task} ctx={ctx} />
          <PhaseChoice value={current.phase} onChange={(phase) => update(plan.allocations.map((a) => a === current ? { ...a, phase } : a))} />
          <div className="plan-flex plan-wrap">
            <button disabled={placements[0] === current} onClick={() => reorder(-1)}>
              <ArrowUp />
              Move up
            </button>
            <button disabled={placements.at(-1) === current} onClick={() => reorder(1)}>
              <ArrowDown />
              Move down
            </button>
            <span>
              {placements.indexOf(current) + 1} of {placements.length}
            </span>
          </div>
          {!current.locked && (
            <button className="plan-soft" onClick={() => beginPlacement(active)}>
              Move to another day
            </button>
          )}
          {!current.locked && (
            <form
              className="plan-flex"
              onSubmit={(e) => {
                e.preventDefault();
                const target = String(new FormData(e.currentTarget).get('target'));
                if (target !== date) place(active, target, current.phase ?? '');
              }}
            >
              <label>
                Planned date
                <input required name="target" type="date" min={today} defaultValue={current.date} />
              </label>
              <button type="submit">Move</button>
            </form>
          )}
          <div className="plan-flex plan-wrap">
            <button
              onClick={() => {
                update(plan.allocations.map((a) => (a === current ? { ...a, locked: !a.locked } : a)));
                close();
              }}
            >
              {current.locked ? (
                <>
                  <LockOpen />
                  Unlock
                </>
              ) : (
                <>
                  <Lock />
                  Lock date
                </>
              )}
            </button>
            <button
              onClick={() => {
                close();
                onEdit(task);
              }}
            >
              Edit task
            </button>
            <button
              disabled={current.locked}
              className="plan-risk"
              onClick={() => {
                change({ ...plan, allocations: plan.allocations.filter((a) => a !== current) }, [
                  ...new Set([...ctx.excluded, active]),
                ]);
                close();
              }}
            >
              Remove from plan
            </button>
          </div>
        </Sheet>
      )}
      {panel === 'leftover' && (
        <Sheet title="Still open" close={close}>
          {rollover.map((a) => {
            const t = byId.get(a.taskId)!;
            const target = editable ? date : today;
            const carried = carriedDays(accepted, t, today);
            return (
              <article key={a.taskId}>
                <TaskInfo task={t} ctx={ctx} />
                {carried >= 3
                  ? <p className="plan-due">{carried} days carried over · Try a smaller step</p>
                  : <p>Planned {label(a.date)}</p>}
                <div className="plan-flex plan-wrap">
                  <button onClick={() => { choose(target); beginPlacement(t.id); }}>Choose phase</button>
                  <button
                    onClick={() => {
                      close();
                      onEdit(t);
                    }}
                  >
                    Edit
                  </button>
                  <button onClick={() => dismiss(a, true)}>Unplan</button>
                  <button onClick={() => dismiss(a, false)}>Dismiss</button>
                </div>
              </article>
            );
          })}
          {!rollover.length && <p>All caught up.</p>}
        </Sheet>
      )}

      {(panel === 'tasks' || panel === 'auto') && (
        <Sheet title={panel === 'auto' ? 'Auto-plan' : 'Add to ' + label(date)} close={close}>
          {panel === 'auto' && (
            <>
              <div className="plan-flex plan-wrap">
                <button className="plan-primary" onClick={() => auto(future)}>
                  {view === 'day'
                    ? 'Plan ' + (date === today ? 'today' : label(date))
                    : view === 'month'
                      ? 'Plan ' + local(date).toLocaleDateString(undefined, { month: 'long' })
                      : 'Plan week'}
                </button>
                {view === 'week' && editable && (
                  <button className="plan-soft" onClick={() => auto([date])}>
                    Plan {date === today ? 'today' : label(date)}
                  </button>
                )}
              </div>
              <div className="plan-between plan-wrap">
                <p>
                  {selected.length ? selected.length + ' selected' : 'Unplanned tasks'} · {plan.buffer}%
                  buffer
                </p>
                <button
                  aria-expanded={custom}
                  onClick={() => {
                    setCustom(!custom);
                    setSelected([]);
                    setSearch('');
                  }}
                >
                  {custom ? 'Reset' : 'Choose tasks'}
                </button>
              </div>
            </>
          )}
          {(panel === 'tasks' || custom) && (
            <>
              <div className="plan-search">
                <MagnifyingGlass />
                <input
                  type="search"
                  aria-label="Search tasks"
                  placeholder="Search tasks"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="plan-list">
                {candidates.map((t) => {
                  const a = allocated.get(t.id);
                  const fixed = a?.locked || ctx.protectedIds.includes(t.id);
                  return (
                    <div className="plan-row" key={t.id}>
                      {panel === 'auto' ? (
                        <label className="plan-select">
                          <input
                            type="checkbox"
                            disabled={fixed}
                            checked={selected.includes(t.id)}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked ? [...selected, t.id] : selected.filter((id) => id !== t.id),
                              )
                            }
                          />
                          <TaskInfo task={t} ctx={ctx} />
                        </label>
                      ) : (
                        <TaskInfo task={t} ctx={ctx} />
                      )}
                      {a && (
                        <span>
                          {a.locked && <Lock size={16} />}
                          {label(a.date)} · {phaseTitle(a.phase)}
                        </span>
                      )}
                      {panel === 'tasks' ? (
                        a?.date === date ? (
                          <Check aria-label="Already planned" />
                        ) : (
                          <button disabled={a?.locked} onClick={() => beginPlacement(t.id)}>
                            {a ? 'Move' : 'Add'}
                          </button>
                        )
                      ) : (
                        !a &&
                        !fixed && (
                          <button
                            aria-label={'Skip ' + t.text}
                            title="Skip in this draft"
                            onClick={() => {
                              setSelected(selected.filter((id) => id !== t.id));
                              change(plan, [...ctx.excluded, t.id]);
                            }}
                          >
                            <X />
                          </button>
                        )
                      )}
                    </div>
                  );
                })}
                {!candidates.length && <p>No matching tasks.</p>}
              </div>
              <div className="plan-between">
                <button onClick={create}>
                  <Plus />
                  New task
                </button>
                {!!ctx.excluded.length && (
                  <button onClick={() => change(plan, [])}>Restore skipped ({ctx.excluded.length})</button>
                )}
              </div>
            </>
          )}
        </Sheet>
      )}
      {panel === 'review' && (
        <Sheet title={dirty ? 'Review draft' : 'No new tasks fit'} close={close}>
          <div className="plan-list">
            {!!criticalRisks.length && (
              <section className="plan-review-risks" aria-label="Urgent and deadline risks">
                <h3>Needs a decision ({criticalRisks.length})</h3>
                {criticalRisks.map(({ task: t, reason, action, day }) => (
                  <div className="plan-row plan-review-risk" key={t.id}>
                    <div className="plan-info">
                      <strong>{t.text}</strong>
                      <p>
                        {reason} · {minutes(remaining(t))}
                      </p>
                    </div>
                    <button
                      className="plan-risk"
                      onClick={() => {
                        close();
                        if (action === 'edit') onEdit(t);
                        else if (action === 'day') display('day', day);
                        else {
                          choose(day);
                          beginPlacement(t.id);
                        }
                      }}
                    >
                      {action === 'edit' ? 'Edit deadline' : action === 'day' ? 'Open day' : 'Choose day'}
                    </button>
                  </div>
                ))}
              </section>
            )}
            {risky.length > 0 && (
              <p className="plan-risk" role="alert">
                {risky.length} {risky.length === 1 ? 'day needs' : 'days need'} attention
              </p>
            )}
            {accepted.buffer !== plan.buffer && (
              <p>
                Daily buffer {accepted.buffer}% → {plan.buffer}%
              </p>
            )}
            {[...reviews]
              .sort((a, b) => Number(b.risk) - Number(a.risk))
              .map(({ day: d, c: after, overlap, risk }) => {
                const before = capacity({ ...ctx, plan: accepted }, d);

                return (
                  <article key={d}>
                    <div className="plan-between">
                      <h3>
                        {weekday(d)}, {label(d)}
                      </h3>
                      <button
                        onClick={() => {
                          display('day', d);
                          close();
                        }}
                      >
                        View <ArrowRight />
                      </button>
                    </div>
                    {d >= today && (
                      <p className={after.shortfall || after.conflicts ? 'plan-risk' : ''}>
                        {before.planned !== after.planned && minutes(before.planned) + ' → '}
                        {minutes(after.planned)} planned ·{' '}
                        {before.available !== after.available && minutes(before.available) + ' → '}
                        {minutes(after.available)} available
                        {after.reserved > 0 && ' · ' + minutes(after.reserved) + ' reserved'}
                      </p>
                    )}
                    {risk && (
                      <div className="plan-between plan-wrap">
                        <span className="plan-risk">
                          {overlap ? 'Overlapping commitments' : loadLabel(after)}
                        </span>
                        {after.planned > 0 && !overlap && (
                          <button onClick={() => rebalance(d)}>Rebalance</button>
                        )}
                      </div>
                    )}
                    {blockChanges.map(({ before: old, after: next }) =>
                      next?.date === d ? (
                        <p key={next.id}>
                          {next.title} · {clockRange(next.start, next.end, ctx.data.settings.clockFormat)}
                        </p>
                      ) : old?.date === d ? (
                        <p key={old.id}>
                          {old.title} · {next ? 'Moved to ' + label(next.date) : 'Removed'}
                        </p>
                      ) : null,
                    )}
                    {changes
                      .filter((a) => a.date === d)
                      .sort((a, b) => (phases.indexOf(a.phase!) < 0 ? 4 : phases.indexOf(a.phase!)) - (phases.indexOf(b.phase!) < 0 ? 4 : phases.indexOf(b.phase!)) || a.order - b.order)
                      .map((a) => {
                        const old = original.get(a.taskId);
                        const previous = prior?.allocations.find((b) => b.taskId === a.taskId);
                        return (
                          <div className="plan-row" key={a.taskId}>
                            <div className="plan-info">
                              <strong>{byId.get(a.taskId)?.text}</strong>
                              <p>
                                {!old
                                  ? byId.has(a.taskId)
                                    ? minutes(remaining(byId.get(a.taskId)!))
                                    : 'Added'
                                  : old.date !== d
                                    ? 'From ' + label(old.date)
                                    : old.order !== a.order
                                      ? 'Position ' + (a.order + 1)
                                      : ''}
                                {(!old || old.date !== d || old.order !== a.order) && ' · '}
                                {old && old.phase !== a.phase ? phaseTitle(old.phase) + ' → ' : ''}{phaseTitle(a.phase)}
                                {a.locked ? ' · Locked' : old?.locked ? ' · Unlocked' : ''}
                              </p>
                            </div>
                            {previous && (previous.date !== d || previous.phase !== a.phase) && (
                              <button
                                onClick={() => {
                                  onChange({
                                    ...plan,
                                    allocations: plan.allocations.map((b) => (b === a ? previous : b)),
                                  });
                                }}
                              >
                                Keep {label(previous.date)} · {phaseTitle(previous.phase)}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    {removed
                      .filter((a) => a.date === d)
                      .map((a) => (
                        <p key={a.taskId}>{byId.get(a.taskId)?.text} · Unplanned</p>
                      ))}
                  </article>
                );
              })}
            {plan.dismissed.length > accepted.dismissed.length && <p>Unfinished reminders updated</p>}
            {!!ctx.excluded.length && <p>{ctx.excluded.length} skipped for this draft</p>}
            {notPlaced}
          </div>
          <div className="plan-between plan-wrap">
            <button onClick={close}>Keep editing</button>
            {dirty && discard}
            {dirty && !previewOnly && save}
          </div>
        </Sheet>
      )}
      {pendingMove && byId.has(pendingMove.id) && (
        <BudgetDecision
          conflict={pendingMove.conflict}
          task={byId.get(pendingMove.id)!.text}
          confirmLabel={allocated.has(pendingMove.id) ? 'Move anyway' : 'Add anyway'}
          adjustLabel={pendingMove.alternative ? 'Use ' + weekday(pendingMove.alternative) + ', ' + label(pendingMove.alternative) : 'Go back'}
          onAdjust={pendingMove.alternative
            ? () => drop(pendingMove.id, pendingMove.alternative!, undefined, false, pendingMove.phase)
            : undefined}
          onCancel={() => setPendingMove(undefined)}
          onConfirm={() => drop(pendingMove.id, pendingMove.target, pendingMove.before, true, pendingMove.phase)}
        />
      )}
    </main>
  );
}
