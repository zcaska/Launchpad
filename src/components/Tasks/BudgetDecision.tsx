import { useId } from 'react';
import { createPortal } from 'react-dom';
import { ClockCountdown, X } from '@phosphor-icons/react';
import { TaskDialog } from './TaskDialog';
import type { ScheduleConflict } from '../../utils/planning/conflict';
import { dateKey } from '../../utils/planning/types';
import { local } from '../../utils/planning/period';
import { minutes } from '../Plan/format';

type Props = {
  conflict: ScheduleConflict;
  task: string;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  onAdjust?: () => void;
  adjustLabel?: string;
};

export function conflictTitle(issue: ScheduleConflict) {
  switch (issue.kind) {
    case 'over': return minutes(issue.required - issue.available) + ' over budget';
    case 'late': return 'After the deadline';
    case 'cutoff': return 'Too late to finish';
    case 'gap': return 'No ' + minutes(issue.minutes) + ' opening';
    case 'displaced': return 'Another task loses its slot';
    case 'estimate': return 'Estimate used up';
  }
}

export function BudgetDecision({
  conflict, task, onCancel, onConfirm, confirmLabel, onAdjust, adjustLabel = 'Adjust task',
}: Props) {
  const titleId = useId();
  const { day, required, available, deadline, kind } = conflict;
  const label = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const when = day === dateKey(new Date()) ? 'Today' : label(local(day));
  const cutoff = deadline && (kind === 'late' ? label(deadline)
    : deadline.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
  return createPortal(
    <TaskDialog titleId={titleId} returnFocus={null} onClose={onCancel}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(25rem,calc(100vw-24px))] max-w-none overflow-y-auto rounded-2xl border border-[var(--lp-rule)] bg-[var(--lp-paper)] p-0 text-[var(--lp-ink)] shadow-2xl">
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
            <ClockCountdown size={19} aria-hidden="true" />{when}{cutoff && ' · Due ' + cutoff}
          </span>
          <button className="-m-2 grid size-11 shrink-0 place-items-center rounded-xl text-[var(--lp-sub)] hover:bg-[var(--lp-control)]"
            type="button" aria-label="Close" onClick={onCancel}><X size={18} /></button>
        </div>
        <h2 id={titleId} className="mt-2 text-xl font-semibold tabular-nums">{conflictTitle(conflict)}</h2>
        <p className="mt-1 line-clamp-2 break-words text-sm text-[var(--lp-sub)]">{kind !== 'estimate' && minutes(conflict.minutes) + ' · '}{task}</p>
        {kind === 'over' && (
          <div className="mt-5">
            <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-rose-500 dark:bg-rose-400">
              <span className="bg-[var(--lp-link)]" style={{width: 100 * available / required + '%'}} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-2 text-xs tabular-nums text-[var(--lp-sub)]">
              <span>{minutes(available)} available</span><span>{minutes(required)} planned</span>
            </div>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2 min-[380px]:flex-row-reverse">
          <button type="button" data-initial-focus onClick={onAdjust ?? onCancel}
            className="min-h-11 flex-1 rounded-xl bg-[var(--lp-link)] px-3 py-2 text-sm font-semibold text-[var(--lp-paper)] hover:opacity-90">
            {adjustLabel}
          </button>
          <button type="button" onClick={onConfirm}
            className="min-h-11 rounded-xl px-3 py-2 text-sm font-medium text-[var(--lp-sub)] hover:bg-[var(--lp-control)]">
            {confirmLabel}
          </button>
        </div>
      </div>
    </TaskDialog>, document.body,
  );
}
