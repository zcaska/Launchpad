import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookmarkSimple, CalendarBlank, Check, CheckCircle, Circle, Clock, Compass, Flag, List, Money, NotePencil, PencilSimple, Play, Plus, Scan, Target, Tray, X } from '@phosphor-icons/react';
import type { DaySchedule, QuickNote } from '../../types';
import { formatEventTime } from '../../utils/textFormatting';
import { formatMinutesToHours, type DayTimeRemaining, type TaskLoadSummary } from '../../utils/timeBudget';
import { parseDeadline } from '../../utils/taskDeadline';
import { orderFocusTasks } from '../../utils/taskUrgency';
import { formatTaskCashEstimate } from '../../utils/taskCashEstimate';
import type { TaskPeriod } from '../../utils/taskPeriod';
import type { collectLooseEnds } from './focusPlan';
import { TaskLinks } from '../Tasks/TaskLinks';
import { ViewPlaceholder } from './DayPlan';

const Radar = lazy(() => import('./CommitmentRadarWidget').then(m => ({ default: m.CommitmentRadarWidget })));
type Resume = { id: string; cue: string };
export type TodayProps = {
  today: QuickNote[];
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
  onSchedule: (id: string) => void;
  onComplete: (task: QuickNote) => void;
  onStep: (id: string, step: string) => void;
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

function Capacity({ time, load, tasks, activeId, onSelect, onTasks }: Pick<TodayProps, 'time' | 'load' | 'onTasks' | 'onSelect'> & {
  tasks: QuickNote[];
  activeId?: string;
}) {
  const free = time.totalMinutes - load.pendingMinutes;
  const over = free < 0;
  const scaleTotal = Math.max(time.totalMinutes, load.pendingMinutes, 1);
  const budgetMark = over ? (time.totalMinutes / scaleTotal) * 100 : null;

  const MAX_INDIVIDUAL = tasks.length <= 5 ? tasks.length : 4;
  const visibleTasks = tasks.slice(0, MAX_INDIVIDUAL);
  const overflowTasks = tasks.slice(MAX_INDIVIDUAL);
  const overflowMinutes = overflowTasks.reduce((sum, t) => sum + (t.durationMinutes || 30), 0);
  const taskMinutesSum = tasks.reduce((sum, t) => sum + (t.durationMinutes || 30), 0);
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
      minutes: t.durationMinutes || 30,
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

  return <section className="lp-capacity" aria-label="Time budget">
    <h3><Clock size={20} />Time budget</h3>
    {time.isDayOff && <p className="text-xs">Today is a day off. You can change workdays in Settings.</p>}
    <div className="lp-net"><strong>{formatMinutesToHours(Math.abs(free))}</strong> {over ? 'over budget' : 'to spare'}</div>

    <div className="lp-meter-wrap">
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
    </div>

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
    {over && <button className="lp-link" onClick={() => onTasks('Today')}>Review today’s plan <ArrowRight /></button>}
  </section>;
}

function Capture({onToday, onAdd, text, setText, time}: Pick<TodayProps, 'onToday'|'onAdd'|'time'> & {
  text: string;
  setText: (value: string) => void;
}) {
  const submitted = useRef(false);
  return <form className="lp-capture" onSubmit={e => {
    e.preventDefault();
    if (text.trim() && !submitted.current) {
      submitted.current = true;
      onToday(text.trim());
      setText('');
    }
  }}>
    <label htmlFor="lp-first">Due today · 30 min estimate</label>
    <div><input id="lp-first" value={text} onChange={e => { submitted.current = false; setText(e.target.value); }} placeholder="Write a task" required />
      <button className="lp-primary" disabled={!text.trim()}>Add to today <ArrowRight size={17} /></button>
    </div>
    {text.trim() && time.totalMinutes < 30 && <small role="status">
      {time.isDayOff ? 'Today is a day off.' : `This puts you ${30 - time.totalMinutes} min over today’s budget.`} You can still add it.
    </small>}
    {!text && <button type="button" className="lp-text" onClick={onAdd}>Choose a different date or duration</button>}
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
  const [expanded, setExpanded] = useState(false);
  const [checklist, setChecklist] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const ranked = useMemo(() => orderFocusTasks(today, now), [today, now]);
  const active = ranked.find(t => t.id === selected) ?? ranked.find(t => t.id === resume?.id) ?? ranked[0];
  const task = active ?? plan.candidate;
  const step = active?.subtasks?.find(s => !s.isDone);
  const rest = active?.subtasks?.filter(s => !s.isDone).length ?? 0;
  const cue = active && resume?.id === active.id ? resume.cue : '';
  const due = task && parseDeadline(task.deadline, now);
  const remaining = due ? due.getTime() - now.getTime() : Infinity;
  const duration = task?.durationMinutes || 30;
  const cash = task && p.castle && formatTaskCashEstimate(task, now);
  const queue = ranked.filter(t => t.id !== active?.id);
  const done = today.filter(t => t.isDone);
  const upcoming = useMemo(() => {
    if (ranked.length > 1) return [];
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return all.flatMap(t => {
      if (t.isDone) return [];
      const date = parseDeadline(t.deadline, now);
      return date && date >= tomorrow ? [{task:t, date}] : [];
    }).sort((a,b) => +a.date - +b.date).slice(0,3);
  }, [all, now, ranked.length]);
  useEffect(() => { setChecklist(false); }, [active?.id]);
  function returnToTop() {
    scroll.current?.scrollTo({top: 0});
    heading.current?.focus({preventScroll: true});
  }
  function choose(id: string) { onSelect(id); returnToTop(); }
  const awaitingReview = done.some(item => item.pendingReflection);
  const title = task?.text ?? (awaitingReview ? 'Daily review pending' : done.length ? 'All done for today' : 'What’s first today?');
  return <div className="lp-today" ref={scroll} data-quiet={quiet}>
    <div className="lp-inner">
      <div className="lp-datebar">
        {quiet ? <button className="lp-link" onClick={() => onFocus(false)}><ArrowLeft size={18}/> Back to today</button> :
          <div className="lp-date"><h2>Today</h2><span>{now.toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'short'})}</span></div>}
        {quiet ? <button className="lp-link" onClick={p.onAdd}><Plus size={18}/>Capture a task</button> :
          <div className="lp-switch" role="group" aria-label="Dashboard view">
            <button aria-pressed={!radar} onClick={() => setRadar(false)}><List size={18}/>Plan</button>
            <button aria-pressed={radar} onClick={() => setRadar(true)}><Scan size={18}/>Radar</button>
          </div>}
      </div>
      {!quiet && radar ? <Suspense fallback={<ViewPlaceholder label="Radar"/>}>
        <Radar schedule={p.schedule} tasks={all} todayBufferMinutes={p.time.totalMinutes - load.pendingMinutes}
          onPreviewTask={onOpen} onSelectTask={onSelect} onOpenTasks={() => onTasks('All time')}/>
      </Suspense> : <>
        <section className="lp-hero" aria-label="Current focus">
          <div className="lp-sky" aria-hidden="true"/>
          <div className="lp-story">
            <div className="lp-kicker">
              {cue ? <BookmarkSimple weight="fill"/> : done.length && !task ? <CheckCircle/> : <Target/>}
              {cue ? 'Pick up where you left off' : quiet ? 'In focus' : active ? 'Your focus' : task ? (due ? 'Past due' : 'From undated tasks') : awaitingReview ? 'Tasks finished' : done.length ? 'Plan complete' : 'A clear day'}
            </div>
            <h2 ref={heading} tabIndex={-1} aria-live="polite">{title}</h2>
            {task && <div className="lp-meta">
              <span title="Estimated duration"><b aria-hidden="true">≈</b><span className="sr-only">Estimated duration </span>{formatMinutesToHours(duration)}</span>
              {due && <span data-late={remaining <= duration*60000}><CalendarBlank/>{remaining < 0 ? 'Past due' : 'Due'} {active ? formatEventTime(due,p.clock) : due.toLocaleDateString(undefined,{day:'numeric',month:'short'})}</span>}
              {task.priority && <span><Flag aria-hidden="true"/><span className="sr-only">Priority </span>{task.priority[0].toUpperCase()+task.priority.slice(1)}</span>}
              {cash && <span className="lp-reward" title="Estimated reward"><Money weight="duotone" aria-hidden="true"/><span className="sr-only">Estimated reward </span>{cash}</span>}
            </div>}
            {cue && <div className="lp-cue"><span>{cue}</span><button aria-label="Clear return note" onClick={() => p.onResume(null)}><X size={17}/></button></div>}
            {step && (quiet || !cue) && <div className="lp-next"><strong>Next step</strong> {step.text}</div>}
            {active ? <>
              <div className="lp-actions">
                {quiet ? <button className="lp-primary" onClick={() => step ? p.onStep(active.id,step.id) : p.onComplete(active)}>
                  <Check weight="bold"/>{rest > 1 ? 'Finish step' : 'Complete task'}</button> :
                  <button className="lp-primary" onClick={() => { onSelect(active.id); onFocus(true); returnToTop(); }}>
                    <Play size={17} weight="fill"/>{cue ? 'Resume focus' : 'Start focus'}</button>}
                {!quiet && <button className="lp-text" onClick={() => p.onComplete(active)}><CheckCircle/>Mark done</button>}
                {quiet && <ReturnNote key={active.id} task={active} resume={resume} onResume={p.onResume} onFocus={onFocus}/>}
              </div>
            </> : task ? <div className="lp-actions">
              <button className="lp-primary" onClick={() => task.deadline ? p.onEdit(task) : p.onSchedule(task.id)}>
                <CalendarBlank/>{task.deadline ? 'Review deadline' : 'Set due today'}</button>
              <button className="lp-text" onClick={e => onOpen(task.id,e.currentTarget)}>View task <ArrowRight/></button>
            </div> : done.length ? <div className="lp-actions">
              {awaitingReview && p.onReview
                ? <button className="lp-primary" onClick={p.onReview}><NotePencil/>Review tasks</button>
                : <button className="lp-primary" onClick={p.onIdea}><Compass/>Explore an idea</button>}
              <button className="lp-text" onClick={p.onAdd}><Plus/>New task</button>
            </div> : <Capture onToday={p.onToday} onAdd={p.onAdd} text={draft} setText={setDraft} time={p.time}/>}
          </div>
        </section>
        {active && <div className="lp-tools">
          <button onClick={e => onOpen(active.id,e.currentTarget)}><NotePencil/>Task details</button>
          <button onClick={() => p.onEdit(active)}><PencilSimple/>Edit</button>
          {!!active.subtasks?.length && <button aria-expanded={checklist} onClick={() => setChecklist(!checklist)}><List/>Steps {active.subtasks.length-rest}/{active.subtasks.length}</button>}
          <TaskLinks links={active.attachedUrls} variant="plain" />
        </div>}
        {checklist && active?.subtasks?.map(s => <button className="lp-step" key={s.id} aria-pressed={s.isDone} onClick={() => p.onStep(active.id,s.id)}>
          {s.isDone ? <CheckCircle weight="fill"/> : <Circle/>}<span className="flex-1 text-left">{s.text}</span>
          {s.durationMinutes ? <small className="ml-auto tabular-nums text-xs opacity-75">{formatMinutesToHours(s.durationMinutes)}</small> : null}</button>)}
        {!quiet && <div className="lp-deck">
          <section className="lp-queue" aria-label="Day plan">
            <div className="lp-section-title"><h3>{queue.length ? 'Up next' : upcoming.length ? 'Coming up' : 'Today’s list'}</h3>
              <button className="lp-link" onClick={() => onTasks('All time')}>All tasks <ArrowRight size={16}/></button>
            </div>
            {queue.slice(0,expanded ? undefined : 3).map(t => {
              const date = parseDeadline(t.deadline,now);
              return <button key={t.id} className="lp-row" aria-label={'Focus on '+t.text} onClick={() => choose(t.id)}>
                <span className="lp-dot" data-level={t.priority}/><span>{t.text}</span>
                <small>{formatMinutesToHours(t.durationMinutes || 30)}</small><time>{date && formatEventTime(date,p.clock)}</time><ArrowRight size={17}/>
              </button>;
            })}
            {queue.length > 3 && <button className="lp-link" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Show '+(queue.length-3)+' more'}</button>}
            {!queue.length && upcoming.map(({task:t,date}) => <button className="lp-row" key={t.id} onClick={e => onOpen(t.id,e.currentTarget)}>
              <span className="lp-dot" data-level={t.priority}/><span>{t.text}</span><small>{formatMinutesToHours(t.durationMinutes || 30)}</small>
              <time>{date.toLocaleDateString(undefined,{day:'numeric',month:'short'})}</time><ArrowRight size={17}/>
            </button>)}
            {!queue.length && !upcoming.length && <p className="lp-hint">{active ? 'This is your only task due today.' : done.length ? 'Nothing else due today.' : 'Tasks you schedule for today will appear here.'}</p>}
            <div className="lp-links">
              <button className="lp-link" onClick={p.onAdd}><Plus size={18}/>Add task</button>
              {!!plan.undated && <button className="lp-link" onClick={() => onTasks('Undated')}><Tray size={18}/>Undated ({plan.undated})</button>}
              {!!plan.overdue && <button className="lp-link" onClick={() => onTasks('All time')}>{plan.overdue} past due</button>}
            </div>
            {!!done.length && <details><summary>Completed today ({done.length})</summary>{done.map(t => <button className="lp-step" key={t.id} onClick={e => onOpen(t.id,e.currentTarget)}><CheckCircle/>{t.text}</button>)}</details>}
          </section>
          <Capacity time={p.time} load={load} tasks={ranked} activeId={active?.id} onSelect={choose} onTasks={onTasks}/>
        </div>}
      </>}
    </div>
  </div>;
}
