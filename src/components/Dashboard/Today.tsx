import { FocusClock } from './FocusClock';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookmarkSimple, CalendarBlank, Check, CheckCircle, Info, Clock, Compass, Flag, List, Money, NotePencil, PencilSimple, Play, Plus, Scan, Target, X } from '@phosphor-icons/react';
import type { DaySchedule, QuickNote } from '../../types';
import { formatEventTime } from '../../utils/textFormatting';
import { formatMinutesToHours, type DayTimeRemaining, type TaskLoadSummary } from '../../utils/timeBudget';
import { phaseTitle, planningMinute } from '../../utils/planning/phaseClock';
import { dayBlocks } from '../../utils/planning/phases';
import { dateKey, type EnergyEntry, type Phase, type Planning } from '../../utils/planning/types';
import { remaining as workLeft } from '../../utils/planning/rules';
import { parseDeadline } from '../../utils/taskDeadline';
import { orderFocusTasks } from '../../utils/taskUrgency';
import { CASH_ESTIMATE_LABEL, formatTaskCashEstimate } from '../../utils/taskCashEstimate';
import type { TaskPeriod } from '../../utils/taskPeriod';
import type { collectLooseEnds } from './focusPlan';
import { TaskLinkCatalogue } from '../Tasks/TaskLinkCatalogue';
import { FocusSubtasksDialog } from './FocusSubtasksDialog';
import { ViewPlaceholder } from './DayPlan';
import TimeHorizon, { type HorizonProps } from '../Plan/TimeHorizon';
import { todayFlow } from '../../utils/planning/todayFlow';
import { remainingMeetings } from '../../utils/planning/horizon';
import { clock as slotClock } from '../Plan/format';
import { TodayAgenda } from './TodayAgenda';
import { DayStrip } from '../Plan/DayStrip';
import { BudgetDecision } from '../Tasks/BudgetDecision';
import { taskPlanningConflict } from '../Tasks/taskPlanning';
import type { ScheduleConflict } from '../../utils/planning/conflict';

const Radar = lazy(() => import('./CommitmentRadarWidget').then(m => ({ default: m.CommitmentRadarWidget })));
type Resume = { id: string; cue: string };
export type TodayProps = {
  horizon?: Pick<HorizonProps, 'ctx' | 'budget'>;
  today: QuickNote[];
  accepted?: Planning;
  onEnergyChange?: (entries: EnergyEntry[]) => void;
  onMovePhase?: (id: string, phase: Phase) => Promise<boolean>;
  onPlan?: () => void;
  all: QuickNote[];
  plan: ReturnType<typeof collectLooseEnds>;
  schedule?: DaySchedule;
  time: DayTimeRemaining;
  load: TaskLoadSummary;
  now: Date;
  clock: '12h' | '24h';
  selected: string | null;
  castle: boolean;
  quiet: boolean;
  resume: Resume | null;
  onResume: (value: Resume | null) => void;
  onSelect: (id: string) => void;
  onFocus: (active: boolean) => void;
  onOpen: (id: string, trigger: HTMLButtonElement | SVGGElement) => void;
  onEdit: (task: QuickNote) => void;
  onTasks: (period: TaskPeriod) => void;
  onAdd: () => void;
  onToday: (title: string) => void;
  onAdjustToday?: (title: string) => void;
  onComplete: (task: QuickNote) => void;
  onStep: (id: string, step: string) => void;
  onSubtasksChange?: (id: string, subtasks: NonNullable<QuickNote['subtasks']>) => void;
  onReview?: () => void;
  onIdea: () => void;
};

const PRIORITY_PALETTES: Record<string, string[]> = {
  urgent: ['#e05252', '#f07167', '#c43e4b', '#ff8b7b'],
  high:   ['#e08e36', '#f2a65a', '#c8712b', '#f4c078'],
  medium: ['#248f7d', '#2ea89c', '#3b7ea1', '#5bb8a7'],
  low:    ['#6b82a8', '#8398bd', '#566d91', '#9db0cf'],
};

function segmentColor(priority: QuickNote['priority'] | undefined, indexInPriority: number) {
  const palette = PRIORITY_PALETTES[priority ?? 'medium'] ?? PRIORITY_PALETTES.medium;
  return palette[indexInPriority % palette.length];
}

function Capacity({ time, load, tasks, activeId, onSelect, onTasks, onPlan }: Pick<TodayProps, 'time' | 'load' | 'onTasks' | 'onSelect' | 'onPlan'> & {
  tasks: QuickNote[];
  activeId?: string;
}) {
  const minutes = workLeft;
  const free = time.totalMinutes - load.pendingMinutes;
  const over = free < 0;
  const scaleTotal = Math.max(time.totalMinutes, load.pendingMinutes, 1);
  const budgetMark = over ? (time.totalMinutes / scaleTotal) * 100 : null;

  const MAX_INDIVIDUAL = tasks.length <= 5 ? tasks.length : 4;
  const visibleTasks = tasks.slice(0, MAX_INDIVIDUAL);
  const overflowTasks = tasks.slice(MAX_INDIVIDUAL);
  const overflowMinutes = overflowTasks.reduce((sum, t) => sum + minutes(t), 0);
  const taskMinutesSum = tasks.reduce((sum, t) => sum + minutes(t), 0);
  const extraMinutes = Math.max(0, load.pendingMinutes - taskMinutesSum);

  const priorityCounts: Record<string, number> = {};
  const segments: Array<{
    key: string;
    label: string;
    minutes: number;
    color: string;
    taskId?: string;
    isActive?: boolean;
  }> = visibleTasks.map(t => {
    const key = t.priority ?? 'medium';
    const count = priorityCounts[key] ?? 0;
    priorityCounts[key] = count + 1;
    return {
      key: t.id,
      label: t.text,
      minutes: minutes(t),
      color: segmentColor(t.priority, count),
      taskId: t.id,
      isActive: t.id === activeId,
    };
  });

  if (overflowMinutes > 0) {
    segments.push({
      key: 'overflow',
      label: `${overflowTasks.length} more task${overflowTasks.length === 1 ? '' : 's'}`,
      minutes: overflowMinutes,
      color: 'var(--sub)',
    });
  }
  if (extraMinutes > 0) {
    segments.push({
      key: 'focus-extra',
      label: 'Daily focus',
      minutes: extraMinutes,
      color: 'var(--accent)',
    });
  }

  return <section className="lp-capacity" data-over={over} aria-label="Time budget">
    <h3><Clock size={20} weight="duotone" />Time budget</h3>
    {time.isDayOff && <p className="text-xs">Today is a day off. You can change workdays in Settings.</p>}
    <div className="lp-net"><strong>{formatMinutesToHours(Math.abs(free))}</strong> {over ? 'over budget' : 'to spare'}</div>

    {segments.length > 0 && <div className="lp-meter-wrap">
      <div className="lp-meter" role="group" aria-label="Planned task durations compared to available time">
        {segments.map(seg => {
          const width = Math.max(0, (seg.minutes / scaleTotal) * 100);
          const label = `${seg.label} · ${formatMinutesToHours(seg.minutes)}`;
          if (seg.taskId) {
            return (
              <button
                key={seg.key}
                type="button"
                className="lp-meter-seg"
                data-active={seg.isActive || undefined}
                style={{ width: `${width}%`, backgroundColor: seg.color }}
                title={label}
                aria-label={`Focus on ${label}`}
                onClick={() => onSelect(seg.taskId!)}
              />
            );
          }
          return (
            <span
              key={seg.key}
              className="lp-meter-seg"
              style={{ width: `${width}%`, backgroundColor: seg.color, opacity: 0.55 }}
              title={label}
            />
          );
        })}
      </div>
      {budgetMark !== null && (
        <span
          className="lp-meter-limit"
          style={{ left: `${budgetMark}%` }}
          title={`Available budget: ${time.formatted}`}
          aria-hidden="true"
        />
      )}
    </div>}

    {segments.length > 0 && (
      <ul className="lp-breakdown" aria-label="Task time breakdown">
        {segments.map(seg => (
          <li key={seg.key}>
            <span className="lp-breakdown-dot" style={{ backgroundColor: seg.color }} aria-hidden="true" />
            <span className="lp-breakdown-name" data-active={seg.isActive || undefined}>{seg.label}</span>
            <span className="lp-breakdown-time">{formatMinutesToHours(seg.minutes)}</span>
          </li>
        ))}
        {!over && free > 0 && (
          <li className="lp-breakdown-free">
            <span className="lp-breakdown-dot lp-breakdown-dot--free" aria-hidden="true" />
            <span className="lp-breakdown-name">Free time</span>
            <span className="lp-breakdown-time">{formatMinutesToHours(free)}</span>
          </li>
        )}
      </ul>
    )}

    <dl>
      <div><dt>Work planned</dt><dd>{load.formattedPending}</dd></div>
      <div><dt>Time available</dt><dd>{time.formatted}</dd></div>
    </dl>
    {over && <button className="lp-link" onClick={onPlan ?? (() => onTasks('Today'))}>Review today’s plan <ArrowRight /></button>}
  </section>;
}

function Capture({onToday, onAdd, text, setText}: Pick<TodayProps, 'onToday'|'onAdd'> & {
  text: string;
  setText: (value: string) => void;
}) {
  return <form className="lp-capture" onSubmit={e => {
    e.preventDefault();
    if (text.trim()) onToday(text.trim());
  }}>
    <label className="sr-only" htmlFor="lp-first">Task name</label>
    <div><input id="lp-first" value={text} onChange={e => setText(e.target.value)} placeholder="Write a task" required />
      <button className="lp-primary" disabled={!text.trim()}>Add to today <ArrowRight size={17} /></button>
    </div>
    <button type="button" className="lp-text" onClick={onAdd}><CalendarBlank/>Today <Clock/>30 min <PencilSimple/></button>
  </form>;
}

function ReturnNote({task, resume, onResume, onFocus}: Pick<TodayProps, 'resume'|'onResume'|'onFocus'> & {task: QuickNote}) {
  const [editing, setEditing] = useState(false);
  const [cue, setCue] = useState('');
  const current = resume?.id === task.id ? resume.cue : '';
  if (!editing) return <button className="lp-text" onClick={() => { setCue(current); setEditing(true); }}>
    <BookmarkSimple size={18}/>{current ? 'Edit return note' : 'Pause with a note'}
  </button>;
  return <form className="lp-note" onSubmit={e => {
    e.preventDefault();
    if (!cue.trim()) return;
    onResume({id:task.id, cue:cue.trim()});
    setEditing(false);
    onFocus(false);
  }}>
    <label htmlFor="lp-return">Where will you pick up?</label>
    <input id="lp-return" autoFocus maxLength={180} placeholder="e.g. Start with question 3 on page 12" value={cue} onChange={e => setCue(e.target.value)}/>
    <p>{resume && !current ? 'Replaces your other return note in this tab.' : 'Kept in this tab until you clear it or finish the task.'}</p>
    <div className="lp-actions"><button className="lp-primary" disabled={!cue.trim()}>Save & pause</button>
    <button className="lp-text" type="button" onClick={() => setEditing(false)}>Cancel</button></div>
  </form>;
}

export function Today(p: TodayProps) {
  const {now, today, all, plan, load, quiet, selected, resume, onSelect, onFocus, onTasks, onOpen} = p;
  const [radar, setRadar] = useState(false);
  const [draft, setDraft] = useState('');
  const [decision, setDecision] = useState<{ conflict: ScheduleConflict; title: string }>();
  function saveToday(title: string) {
    setDecision(undefined);
    p.onToday(title);
    setDraft('');
  }
  function checkToday(title: string) {
    const now = new Date();
    const conflict = taskPlanningConflict({
      text: title, deadline: dateKey(now), durationMinutes: 30, priority: 'medium',
    }, p.all, now, p.time.totalMinutes, undefined, p.accepted ? p.horizon?.ctx : undefined);
    if (conflict) setDecision({ conflict, title });
    else saveToday(title);
  }
  const [expanded, setExpanded] = useState(false);
  const [checklist, setChecklist] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const node = scroll.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setDesktop(entry.contentRect.width >= 701));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const heading = useRef<HTMLHeadingElement>(null);
  const ranked = useMemo(() => p.accepted ? today.filter(t => !t.isDone) : orderFocusTasks(today, now), [today, now, p.accepted]);
  const {active, queue, earlier, current, date: planDate, phaseOf, move} = todayFlow(ranked, now, selected, resume?.id, p.horizon);
  const placed = new Set(p.accepted?.allocations.filter(a => a.date === planDate).map(a => a.taskId));
  const outside = p.accepted ? ranked.filter(t => !placed.has(t.id)) : [];
  const meetings = p.horizon ? remainingMeetings(p.horizon.ctx) : [];
  const meeting = meetings[0];
  const minute = p.schedule ? planningMinute(now, p.schedule) : now.getHours() * 60 + now.getMinutes();
  const inMeeting = meeting && meeting.start <= minute;
  const agenda = p.horizon && meeting ? <TodayAgenda {...p.horizon} onPlan={p.onPlan}/> : undefined;
  const later = !active && queue.length > 0;
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState(false);
  async function moveTo(id: string, target: Phase) {
    if (!p.onMovePhase || moving) return;
    setMoving(true);
    try { setMoveError(!await p.onMovePhase(id, target)); }
    catch { setMoveError(true); }
    finally { setMoving(false); }
  }
  const dueLabel = (date: Date) => dateKey(date) === dateKey(now) ? formatEventTime(date,p.clock)
    : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const phaseLabel = current && (!active || !phaseOf.has(active.id) || phaseOf.get(active.id)?.active)
    ? phaseTitle(current.id) + ' until ' + formatEventTime(slotClock(current.end % 1440), p.clock)
    : undefined;
  const task = active ?? (ranked.length || meeting ? undefined : plan.candidate);
  const step = active?.subtasks?.find(s => !s.isDone);
  const rest = active?.subtasks?.filter(s => !s.isDone).length ?? 0;
  const cue = active && resume?.id === active.id ? resume.cue : '';
  const due = task && parseDeadline(task.deadline, now);
  const remaining = due ? due.getTime() - now.getTime() : Infinity;
  const duration = task ? workLeft(task) : 30;
  const showSteps = active && ((step && (quiet || !cue)) || !!active.subtasks?.length);
  const links = active && !quiet && <TaskLinkCatalogue key={active.id} links={active.attachedUrls} />;
  const cash = task && p.castle && formatTaskCashEstimate(task, now);
  const done = today.filter(t => t.isDone);
  const upcoming = useMemo(() => {
    if (ranked.length > 1) return [];
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return all.flatMap(t => {
      if (t.isDone || ranked.some(item => item.id === t.id)) return [];
      const date = parseDeadline(t.deadline, now);
      return date && date >= tomorrow ? [{task:t, date}] : [];
    }).sort((a,b) => +a.date - +b.date).slice(0,3);
  }, [all, now, ranked]);
  useEffect(() => { setChecklist(false); }, [active?.id]);
  function returnToTop() {
    scroll.current?.scrollTo({top: 0});
    heading.current?.focus({preventScroll: true});
  }
  function choose(id: string) { onSelect(id); returnToTop(); }
  const awaitingReview = done.some(item => item.pendingReflection);
  const waiting = !task && (ranked.length > 0 || !!meeting);
  const featuredMeeting = !task && (inMeeting || (!later && !earlier.length)) ? meeting : undefined;
  const title = task?.text ?? (inMeeting ? meeting.title : later ? queue[0].text : earlier.length ? 'Still open from earlier' : meeting?.title ?? (awaitingReview ? 'Daily review pending' : done.length ? 'All done for today' : 'What’s first today?'));
  const waitingLabel = inMeeting ? 'Now · until ' + formatEventTime(slotClock(meeting.end % 1440), p.clock)
    : later ? 'Next up in ' + phaseTitle(phaseOf.get(queue[0].id)?.id)
    : earlier.length ? 'Choose when to continue'
    : meeting ? (meeting.start - minute <= 10 ? 'In ' + (meeting.start - minute) + 'm · ' : 'Next at ') +
      formatEventTime(slotClock(meeting.start % 1440), p.clock) : '';
  return <div className="lp-today" ref={scroll} data-quiet={quiet}>
    <div className="lp-inner">
      <div className="lp-datebar">
        {quiet ? <button className="lp-link" onClick={() => onFocus(false)}><ArrowLeft size={18}/> Back to today</button> :
          <div className="lp-date"><h2>Today</h2><span>{now.toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'short'})}</span></div>}
        {quiet ? <button className="lp-link" onClick={p.onAdd}><Plus size={18}/>Capture a task</button> :
          <div className="lp-switch" role="group" aria-label="Dashboard view">
            <button aria-pressed={!radar} onClick={() => setRadar(false)}><List size={18}/>Queue</button>
            <button aria-pressed={radar} onClick={() => setRadar(true)}><Scan size={18}/>Radar</button>
          </div>}
      </div>
      {!quiet && radar ? <>
        {agenda}
        <Suspense fallback={<ViewPlaceholder label="Radar"/>}>
        <Radar schedule={p.schedule} tasks={all} todayBufferMinutes={p.time.totalMinutes - load.pendingMinutes} todayConflicts={p.horizon?.budget.conflicts ?? 0} planningContext={p.accepted && p.horizon?.ctx}
          onPreviewTask={onOpen} onSelectTask={onSelect} onOpenTasks={() => onTasks('All time')}/>
        </Suspense>
      </> : <>
        <section className="lp-hero" data-task={!!active} aria-label="Current focus">
          <div className="lp-sky" aria-hidden="true"/>
          <div className="lp-hero-toolbar">
            {active && <div className="lp-card-controls">
              <button type="button" aria-label="Task details" title="Task details" onClick={e => onOpen(active.id,e.currentTarget)}><Info aria-hidden="true" /></button>
              <button type="button" aria-label="Edit task" title="Edit task" onClick={() => p.onEdit(active)}><PencilSimple aria-hidden="true" /></button>
            </div>}
          </div>
          <div className="lp-story">
            <div className="lp-kicker">
              {cue ? <BookmarkSimple weight="fill"/> : waiting ? <Clock/> : done.length && !task ? <CheckCircle/> : <Target/>}
              {waiting ? waitingLabel : cue ? 'Pick up where you left off' : quiet ? 'In focus' : active ? phaseLabel ?? 'Your focus'
                : task ? 'Past due' : awaitingReview ? 'Tasks finished' : done.length ? 'Plan complete' : phaseLabel ?? 'A clear day'}
            </div>
            <h2 ref={heading} tabIndex={-1} aria-live="polite">{title}</h2>
            {task && <div className="lp-task-timing">
              <div className="lp-meta">
                <span title="Estimated duration"><b aria-hidden="true">≈</b><span className="sr-only">Estimated duration </span>{formatMinutesToHours(duration)}</span>
                {due && <span data-late={remaining <= duration*60000}>
                  <CalendarBlank aria-hidden="true"/>
                  <span>
                    {remaining < 0 ? 'Past due' : 'Due'} {task.deadline === dateKey(now) ? 'today' : active ? dueLabel(due) : due.toLocaleDateString(undefined,{day:'numeric',month:'short'})}
                    {!desktop && active && <FocusClock key={active.id} minutes={duration} running={quiet}
                      clockFormat={p.clock} deadline={+due} compact />}
                  </span>
                </span>}
                {task.priority && <span><Flag aria-hidden="true"/><span className="sr-only">Priority </span>{task.priority[0].toUpperCase()+task.priority.slice(1)}</span>}
                {cash && <span className="lp-reward" title={CASH_ESTIMATE_LABEL}><Money weight="duotone" aria-hidden="true"/><span className="sr-only">{CASH_ESTIMATE_LABEL} </span>{cash}</span>}
              </div>
            </div>}
            {current && !quiet && !!current.tasks.length &&
              (current.tasks.length > 1 || current.tasks[0].id !== active?.id || current.planned > current.available) &&
              <button type="button" className="lp-phase-load"
              data-over={current.planned > current.available} onClick={p.onPlan}>
              {phaseTitle(current.id)} workload &middot; {formatMinutesToHours(current.planned)}
              {current.planned > current.available && ' \u00b7 ' + formatMinutesToHours(current.planned-current.available) + ' over'}
              <ArrowRight size={16}/>
            </button>}
            {cue && <div className="lp-cue"><span>{cue}</span><button aria-label="Clear return note" onClick={() => p.onResume(null)}><X size={17}/></button></div>}
            {active && showSteps && <div className="lp-next">
              <strong>{step ? 'Next step' : 'Subtasks'}</strong>
              <div className="lp-next-line">
                {step && (quiet || !cue) && <span>{step.text}</span>}
                <button type="button" aria-label={`Manage subtasks, ${rest} remaining`} title="Manage subtasks" onClick={() => setChecklist(true)}><List aria-hidden="true" />{rest}</button>
                {links}
              </div>
            </div>}
            {!showSteps && links}
            {p.horizon && (!active || quiet) && <TimeHorizon {...p.horizon} task={active} focusing={quiet} featuredMeetingId={featuredMeeting?.id} part="work" />}
            {active ? <>
              <div className="lp-actions">
                {quiet ? <button className="lp-primary" onClick={() => step ? p.onStep(active.id,step.id) : p.onComplete(active)}>
                  <Check weight="bold"/>{rest > 1 ? 'Finish step' : 'Complete task'}</button> :
                  <button className="lp-primary" data-focus-start onClick={() => { onSelect(active.id); onFocus(true); returnToTop(); }}>
                    <Play size={17} weight="fill"/>{cue ? 'Resume focus' : 'Start focus'}</button>}
                {!quiet && <button className="lp-text" onClick={() => p.onComplete(active)}><CheckCircle/>Mark done</button>}
                {quiet && <ReturnNote key={active.id} task={active} resume={resume} onResume={p.onResume} onFocus={onFocus}/>}
              </div>
            </> : task ? <div className="lp-actions">
              <button className="lp-primary" onClick={() => p.onEdit(task)}>
                <CalendarBlank/>Review deadline</button>
              <button className="lp-text" onClick={e => onOpen(task.id,e.currentTarget)}>View task <ArrowRight/></button>
            </div> : waiting ? <div className="lp-actions">
              <button className="lp-primary" onClick={p.onPlan}><CalendarBlank/>Open day</button>
              {awaitingReview && p.onReview && <button className="lp-text" onClick={p.onReview}>Review tasks</button>}
            </div> : done.length ? <div className="lp-actions">
              {awaitingReview && p.onReview
                ? <button className="lp-primary" onClick={p.onReview}><NotePencil/>Review tasks</button>
                : <button className="lp-primary" onClick={p.onIdea}><Compass/>Explore an idea</button>}
              <button className="lp-text" onClick={p.onAdd}><Plus/>New task</button>
            </div> : <Capture onToday={checkToday} onAdd={() => draft.trim() && p.onAdjustToday ? p.onAdjustToday(draft.trim()) : p.onAdd()} text={draft} setText={setDraft}/>}
          </div>
          {desktop && active && <FocusClock key={active.id} minutes={duration} running={quiet} clockFormat={p.clock}
            deadline={due ? +due : undefined} />}
        </section>
        {p.horizon && <TimeHorizon key={JSON.stringify([active?.id, quiet])}
          {...p.horizon} task={active} focusing={quiet} agenda={quiet ? undefined : agenda}
          featuredMeetingId={featuredMeeting?.id} part="agenda" />}
        {!quiet && (earlier.length > 0 || move || moveError) && <section className="lp-phase-changes" aria-label="Phase changes">
          {moveError && <p role="alert">Could not save this move. Check your plan and try again.</p>}
          {earlier.length > 0 && (active || later || inMeeting) && <h3>Still open</h3>}
          {earlier.map(t => <div key={t.id}>
            <button type="button" onClick={() => choose(t.id)}>{t.text}
              <small>{phaseTitle(phaseOf.get(t.id)?.id)} &middot; {formatMinutesToHours(workLeft(t))}</small>
            </button>
            {current && p.onMovePhase ? <button type="button" className="lp-link" disabled={moving}
              onClick={() => moveTo(t.id,current.id)}>Move to {phaseTitle(current.id)}</button> :
              <button type="button" className="lp-link" onClick={p.onPlan}>Open day</button>}
          </div>)}
          {move && p.onMovePhase && <div>
            <span>{move.task.id === active?.id ? 'Prefer to do this later?' : move.task.text}</span>
            <button type="button" className="lp-link" disabled={moving}
              onClick={() => moveTo(move.task.id,move.target)}>Move to {phaseTitle(move.target)}</button>
          </div>}
        </section>}
        {checklist && active && p.onSubtasksChange && <FocusSubtasksDialog key={active.id} task={active}
          onSave={subtasks => p.onSubtasksChange?.(active.id, subtasks)} onClose={() => setChecklist(false)} />}

        {!quiet && <div className="lp-deck">
          <section className="lp-queue" aria-label="Day plan">
            <div className="lp-section-title"><h3>{later ? 'Later today' : queue.length ? 'Up next' : upcoming.length ? 'Coming up' : 'Today’s plan'}</h3>
              <button className="lp-link" onClick={() => onTasks('All time')}>All tasks <ArrowRight size={16}/></button>
            </div>
            {!!outside.length && <button className="lp-link" onClick={p.onPlan}>
              Due or overdue outside your plan ({outside.length}) <ArrowRight size={16}/>
            </button>}
            {queue.slice(0,expanded ? undefined : 3).map(t => {
              const date = parseDeadline(t.deadline,now);
              return <button key={t.id} className="lp-row" aria-label={'Focus on '+t.text} onClick={() => choose(t.id)}>
                <span className="lp-dot" data-level={t.priority}/><span>{t.text}</span>
                <small>{formatMinutesToHours(workLeft(t))}</small><time>{date && t.deadline?.includes(':') ? dueLabel(date) : phaseTitle(phaseOf.get(t.id)?.id)}</time><ArrowRight size={17}/>
              </button>;
            })}
            {queue.length > 3 && <button className="lp-link" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Show '+(queue.length-3)+' more'}</button>}
            {!queue.length && upcoming.map(({task:t,date}) => <button className="lp-row" key={t.id} onClick={e => onOpen(t.id,e.currentTarget)}>
              <span className="lp-dot" data-level={t.priority}/><span>{t.text}</span><small>{formatMinutesToHours(workLeft(t))}</small>
              <time>{date.toLocaleDateString(undefined,{day:'numeric',month:'short'})}</time><ArrowRight size={17}/>
            </button>)}
            {!queue.length && !upcoming.length && !earlier.length && p.horizon && p.onPlan &&
              <button type="button" className="lp-day-preview" onClick={p.onPlan}>
                <DayStrip schedule={p.horizon.ctx.data.settings.daySchedule} format={p.clock}
                  events={dayBlocks(p.horizon.ctx,planDate)}
                  budget={p.horizon.budget} now={now}/>
                <span><CalendarBlank size={18}/>Open day</span>
              </button>}
            <div className="lp-links">
              {(task || waiting || !!done.length || !!upcoming.length) && <button className="lp-link" onClick={p.onAdd}><Plus size={18}/>Add task</button>}
              {!!plan.overdue && <button className="lp-link" onClick={() => onTasks('All time')}>{plan.overdue} past due</button>}
            </div>
            {!!done.length && <details><summary>Completed today ({done.length})</summary>{done.map(t => <button className="lp-step" key={t.id} onClick={e => onOpen(t.id,e.currentTarget)}><CheckCircle/>{t.text}</button>)}</details>}
          </section>
          <Capacity onPlan={p.onPlan} time={p.time} load={load} tasks={ranked} activeId={active?.id} onSelect={choose} onTasks={onTasks}/>
        </div>}
      </>}
      {decision && <BudgetDecision task={decision.title} conflict={decision.conflict} confirmLabel="Add anyway"
        onCancel={() => setDecision(undefined)}
        onAdjust={() => {
          setDecision(undefined);
          p.onAdjustToday?.(decision.title);
        }}
        onConfirm={() => saveToday(decision.title)} />}
    </div>
  </div>;
}
