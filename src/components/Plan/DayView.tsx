import { ArrowRight, Plus } from '@phosphor-icons/react';
import type { QuickNote } from '../../types';
import { dateKey, type Capacity, type Context, type Phase, type Planning } from '../../utils/planning/types';
import { remaining, suggest } from '../../utils/planning/rules';
import { parseDeadline } from '../../utils/taskDeadline';
import { recommendPhase } from '../../utils/planning/rules';
import { phaseSummary } from '../../utils/planning/phases';
import { planningDate, phaseTitle } from '../../utils/planning/phaseClock';
import DayTimeline from './DayTimeline';
import PhaseChoice from './PhaseChoice';
import { minutes as duration, displayClock } from './format';
import './DayView.css';

type Props = {
  ctx: Context;
  date: string;
  budget: Capacity;
  onChange: (plan: Planning) => void;
  onTime: () => void;
  onBrowse: () => void;
  onOptions: (id: string) => void;
  onAdd: () => void;
  onPlace: (id: string) => void;
};

export default function DayView({ ctx, date, budget, onChange, onTime, onBrowse, onOptions, onAdd, onPlace }: Props) {
  const today = planningDate(ctx.now, ctx.data.settings.daySchedule);
  const editable = date >= today;
  const hasTasks = ctx.data.quickNotes.some((task) => !task.isDone && !task.pendingReflection);
  const suggestions = editable && hasTasks ? suggest(ctx, date, 5).filter(({ fits }) => fits) : [];
  const summaries = phaseSummary(ctx, date, budget);
  const byId = new Map(ctx.data.quickNotes.filter((t) => !t.isDone && !t.pendingReflection).map((t) => [t.id, t]));
  const allocations = ctx.plan.allocations.filter((a) => a.date === date && byId.has(a.taskId)).sort((a, b) => a.order - b.order);
  const unassigned = allocations.filter((a) => !a.phase).map((a) => byId.get(a.taskId)!);
  const active = summaries.find((phase) => phase.active);
  const stillOpen = date === today ? summaries.filter((phase) => phase.past).flatMap((phase) => phase.tasks) : [];
  const visiblePhases = date === today ? summaries.filter((phase) => !phase.past) : summaries;
  function setPhase(id: string, phase?: Phase) {
    onChange({ ...ctx.plan, allocations: ctx.plan.allocations.map((a) => a.taskId === id ? { ...a, phase } : a) });
  }
  function taskInfo(task: QuickNote, options = false) {
    const due = parseDeadline(task.deadline, ctx.now);
    return <div className="plan-info">
      {options ? <button className="phase-task-title" onClick={() => onOptions(task.id)}>{task.text}</button> : <strong>{task.text}</strong>}
      <span className="plan-meta">
        <span><i data-priority={task.priority ?? 'medium'} />{!task.durationMinutes && '~'}{duration(remaining(task))}</span>
        {due && <span className={due < ctx.now ? 'plan-risk' : 'plan-due'}>
          {due < ctx.now ? 'Overdue' : 'Due ' + (dateKey(due) === dateKey(ctx.now) ? 'today' : due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}
          {task.deadline?.includes(':') && ' ' + displayClock(due.getHours() * 60 + due.getMinutes(), ctx.data.settings.clockFormat)}
        </span>}
      </span>
    </div>;
  }
  function taskRow(task: QuickNote) {
    const allocation = allocations.find((a) => a.taskId === task.id)!;
    return <div className="phase-task" key={task.id}>
      {taskInfo(task, editable)}
      {editable ? <PhaseChoice label={'Phase for ' + task.text} value={allocation.phase} onChange={(phase) => setPhase(task.id, phase)} /> : <span>{phaseTitle(allocation.phase)}</span>}
    </div>;
  }
  return <div className="plan-day-view">
    <div className="day-phase-plan">
      {editable && <div className="day-actions day-add-first"><button className="plan-soft" onClick={hasTasks ? onBrowse : onAdd}><Plus />{hasTasks ? 'Add task' : 'New task'}</button></div>}
      {stillOpen.length > 0 && editable && <section className="phase-still-open" aria-label="Still open from earlier phases">
        <div className="plan-between plan-wrap"><h2>Still open</h2><span>{duration(stillOpen.reduce((sum, t) => sum + remaining(t), 0))} remaining</span></div>
        {stillOpen.map((task) => <div className="phase-task" key={task.id}>
          <div className="plan-info">{taskInfo(task)}<span className="phase-load">{phaseTitle(allocations.find((a) => a.taskId === task.id)?.phase)}</span></div>
          <div className="plan-flex plan-wrap">
            {active && <button onClick={() => setPhase(task.id, active.id)}>Move to {phaseTitle(active.id)}</button>}
            <button onClick={() => onOptions(task.id)}>Choose phase</button>
          </div>
        </div>)}
      </section>}
      <div className="day-phase-list" aria-label="Task phases">
        {visiblePhases.map((phase) => {
          const over = phase.planned > phase.available;
          const move = over && editable && !phase.past ? phase.tasks.filter((task) => task.priority !== 'urgent' && !ctx.protectedIds.includes(task.id) && !allocations.find((a) => a.taskId === task.id)?.locked).map((task) => ({ task, next: recommendPhase(ctx, date, task, budget) })).find(({ next }) => next && next !== phase.id) : undefined;
          return <section className="day-phase" key={phase.id} aria-label={phase.active ? 'Current phase' : phaseTitle(phase.id)} data-active={phase.active} data-past={phase.past} data-empty={!phase.tasks.length}>
            <div className="phase-overview">
              <header className="phase-heading">
                <h2>{phaseTitle(phase.id)}{phase.active && <span className="phase-current">Now</span>}</h2>
                <span className="phase-hours">{displayClock(phase.start, ctx.data.settings.clockFormat)} &ndash; {displayClock(phase.end, ctx.data.settings.clockFormat)}</span>
              </header>
              {!phase.past && <dl className="phase-capacity-details">
                <div><dt>Planned</dt><dd>{duration(phase.planned)}</dd></div>
                <div><dt>Available</dt><dd>{duration(phase.available)}</dd></div>
              </dl>}
            </div>
            {!phase.past && over && <div className="phase-overage"><strong>{duration(phase.planned - phase.available)} over capacity</strong><span>Choose what to keep in this phase.</span></div>}
            {!phase.tasks.length && <div className="phase-open-space"><span>No tasks planned</span>{editable && <button className="lp-link" onClick={hasTasks ? onBrowse : onAdd}><Plus size={16} aria-hidden="true" />Plan a task</button>}</div>}
            {phase.tasks.map(taskRow)}
            {move?.next && <div className="phase-suggestion"><span>{move.task.text} could move to {phaseTitle(move.next)}.</span><button onClick={() => setPhase(move.task.id, move.next)}>Move</button></div>}
          </section>;
        })}
        {unassigned.length > 0 && <section className="day-phase" aria-label="Tasks needing a phase">
          <h2>Choose a phase</h2>
          {unassigned.map(taskRow)}
        </section>}
      </div>
    </div>
    <aside className="day-support">
      <div className="day-schedule"><DayTimeline key={date} ctx={ctx} date={date} budget={budget} onChange={onChange} onTime={onTime} /></div>
      {suggestions.length > 0 && <section className="day-fits" aria-label="Suggested tasks">
        <div className="plan-between plan-wrap"><h2>Suggested</h2><button onClick={onBrowse}>All tasks <ArrowRight /></button></div>
        {suggestions.map(({ task }) => <div className="plan-row" key={task.id}>{taskInfo(task)}<button className="day-place" aria-label={'Plan ' + task.text} onClick={() => onPlace(task.id)}><Plus /></button></div>)}
        <button onClick={onAdd}><Plus />New task</button>
      </section>}
    </aside>
  </div>;
}
