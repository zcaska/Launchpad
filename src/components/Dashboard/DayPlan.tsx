import { ArrowRight, CheckCircle, Plus, Tray } from '@phosphor-icons/react';
import type { collectLooseEnds } from './focusPlan';
import { formatPeriodMinutes } from '../../utils/taskPeriod';

interface DayPlanProps {
  plan: ReturnType<typeof collectLooseEnds>;
  done: number;
  onAdd: () => void;
  onOpen: (id: string, trigger: HTMLButtonElement) => void;
  onSchedule: (id: string) => void;
  onUndated: () => void;
}

export function DayPlan({ plan, done, onAdd, onOpen, onSchedule, onUndated }: DayPlanProps) {
  const { candidate, overdue, undated } = plan;
  return (
    <section aria-labelledby="day-plan-title" className="flex h-full min-w-0 flex-col gap-3 rounded-2xl border border-serene-border-light bg-white p-4 shadow-subtle dark:border-serene-border-dark dark:bg-serene-surface-dark sm:p-6">
      <div className="flex items-center gap-2 text-sm font-medium text-serene-primary dark:text-serene-primary-dark">
        {done ? <CheckCircle size={21} weight="fill" /> : <Tray size={21} />}
        {done ? `Today’s list · ${done} of ${done} complete` : 'Nothing due today'}
      </div>
      <h2 id="day-plan-title" className="text-xl font-semibold leading-snug tracking-tight text-serene-text-primary dark:text-serene-text-darkPrimary sm:text-2xl">
        {candidate ? (overdue ? 'Still on your list' : 'Give this task a date?') : done ? 'Your day is clear.' : 'What’s one thing you want to do?'}
      </h2>
      {candidate && (
        <button type="button" onClick={e => onOpen(candidate.id, e.currentTarget)}
          className="group flex w-full min-w-0 items-center justify-between gap-3 border-y border-serene-border-light py-3 text-left dark:border-serene-border-dark">
          <span className="min-w-0">
            <span className="line-clamp-2 break-words text-base font-medium [overflow-wrap:anywhere] group-hover:underline">{candidate.text}</span>
            <span className="mt-1 block text-sm text-serene-text-secondary dark:text-serene-text-darkSecondary">
              {overdue ? `${overdue} past due` : 'Undated'}{candidate.durationMinutes ? ` · ${formatPeriodMinutes(candidate.durationMinutes)}` : ''}
            </span>
          </span>
          <ArrowRight className="shrink-0" aria-hidden="true" size={20} />
        </button>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" onClick={e => candidate ? (overdue ? onOpen(candidate.id, e.currentTarget) : onSchedule(candidate.id)) : onAdd()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-serene-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-serene-primary-dark dark:text-stone-950 dark:hover:bg-teal-300">
          {!candidate && <Plus weight="bold" aria-hidden="true" />}
          {candidate ? (overdue ? 'Review task' : candidate.deadline ? 'Edit deadline' : 'Set due today') : 'Add a task'}
        </button>
        {undated > 0 && <button type="button" className="min-h-11 text-sm font-medium text-serene-primary hover:underline dark:text-serene-primary-dark" onClick={onUndated}>View undated ({undated})</button>}
      </div>
    </section>
  );
}

export function ViewPlaceholder({ label, layout = 'grid', overlay = false }: {
  label: string;
  layout?: 'grid' | 'list' | 'stack';
  overlay?: boolean;
}) {
  const shell = (
    <div role="status" className="screen-skeleton" data-layout={layout}>
      <span className="sr-only">Loading {label}</span>
      <div aria-hidden="true">
        <i className="skeleton-title" />
        <div className="skeleton-cards">
          {Array.from({ length: overlay ? 1 : layout === 'list' ? 5 : 3 }, (_, index) => (
            <div className="skeleton-card" key={index}><i /><i /><i /></div>
          ))}
        </div>
      </div>
    </div>
  );
  return overlay ? <div className="skeleton-overlay">{shell}</div> : shell;
}
