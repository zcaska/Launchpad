import { memo, useId, useState } from 'react';
import { ArrowRight, Clock, Info } from '@phosphor-icons/react';
import type { DayTimeRemaining, TaskLoadSummary, BufferSummary } from '../../utils/timeBudget';
import { bufferTextColor } from '../../utils/timeBudget';
import './TimeRadarWidget.css';

interface TimeRadarWidgetProps {
  timeRemaining: DayTimeRemaining;
  taskLoad: TaskLoadSummary;
  buffer: BufferSummary;
  /** Stable visual scale for today's schedule; deliberately does not tick down. */
  scheduleMinutes: number;
  warningThresholdMinutes?: number;
  onOpenTasks: () => void;
}

export const TimeRadarWidget = memo(function TimeRadarWidget({
  timeRemaining, taskLoad, buffer, warningThresholdMinutes = 60, onOpenTasks,
}: TimeRadarWidgetProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const available = Math.max(0, timeRemaining.totalMinutes);
  const workload = Math.max(0, taskLoad.pendingMinutes);
  const overloaded = workload > available;
  const tight = !overloaded && available - workload <= warningThresholdMinutes;
  const state = overloaded ? 'overloaded' : tight ? 'tight' : 'surplus';
  const net = available - workload;
  const netFormatted = `${net < 0 ? '−' : net > 0 ? '+' : ''}${buffer.formatted}`;
  const tooltipId = useId();

  return (
    <section className="mobile-budget min-w-0 rounded-xl border border-serene-border-light bg-white px-3 py-4 dark:border-serene-border-dark dark:bg-serene-surface-dark sm:p-5">
      <div className="md:-mt-2 md:mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <div className="flex items-center gap-1">
          <h2 className="flex items-center gap-2 text-base font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary"><Clock className="budget-icon" aria-hidden="true" /> Time budget</h2>
          <button type="button" className="budget-info-trigger md:hidden" aria-label="Show time budget details" aria-expanded={detailsOpen} aria-describedby={tooltipId} onClick={() => setDetailsOpen((open) => !open)}>
            <Info size={16} aria-hidden="true" />
          </button>
        </div>
        <button type="button" onClick={onOpenTasks} className="inline-flex min-h-11 items-center text-sm font-semibold text-serene-primary dark:text-serene-primary-dark">
          <span>Manage<span className="hidden md:inline"> tasks</span></span>
          <ArrowRight size={14} className="ml-1 md:hidden" aria-hidden="true" />
        </button>
      </div>

      <dl className="budget-summary grid grid-cols-3 md:hidden">
        <div>
          <dt>To spare</dt>
          <dd className={bufferTextColor[state]}>{netFormatted}</dd>
        </div>
        <div>
          <dt>Pending</dt>
          <dd>{taskLoad.formattedPending}</dd>
        </div>
        <div>
          <dt>Available</dt>
          <dd className="text-teal-700 dark:text-teal-300">{timeRemaining.formatted}</dd>
        </div>
      </dl>

      <dl className="mt-3 hidden grid-cols-3 gap-3 text-center md:grid">
        <div className="min-w-0">
          <dt className="text-sm font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary">Net budget</dt>
          <dd className={`mt-1.5 text-3xl lg:text-4xl font-bold tracking-tight tabular-nums motion-safe:transition-colors ${bufferTextColor[state]}`}>{netFormatted}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary">Workload</dt>
          <dd className="mt-1.5 text-3xl lg:text-4xl font-bold tracking-tight tabular-nums">{taskLoad.formattedPending}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary">Available time</dt>
          <dd className="mt-1.5 text-3xl lg:text-4xl font-bold tracking-tight tabular-nums">{timeRemaining.formatted}</dd>
        </div>
      </dl>
      <div className="budget-visual">
      <div id={tooltipId} role="tooltip" className={`budget-tooltip ${detailsOpen ? 'budget-tooltip--visible' : ''}`}>
        <span>Remaining <strong>{timeRemaining.formatted}</strong></span>
        <span>Workload <strong>{taskLoad.formattedPending}</strong></span>
        <span>Net <strong>{netFormatted}</strong></span>
      </div>

      {(overloaded || tight) && (
        <div className="mt-3 hidden text-xs font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary md:block">
          {overloaded ? 'Over capacity' : 'Time running low'}
        </div>
      )}
      </div>
    </section>
  );
});

export default TimeRadarWidget;
