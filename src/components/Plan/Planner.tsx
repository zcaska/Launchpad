import { useRef, useState } from 'react';
import type { AppData, QuickNote } from '../../types';
import {
  applyPlan,
  discardDraft,
  draftKey,
  readDraft,
  sourceKey,
  type Draft,
} from '../../utils/planning/session';
import { emptyPlan, type Planning } from '../../utils/planning/types';
import { sanitizePlanning } from '../../utils/planning/storage';
import PlanScreen from './PlanScreen';
import { planningDate } from '../../utils/planning/phaseClock';

interface Props {
  initialView?: 'week' | 'day';
  data: AppData;
  now: Date;
  active: string[];
  cloud: boolean;
  onEdit: (task: QuickNote) => void;
  onAdd: (date: string) => void;
  save: (expected: AppData, next: AppData) => Promise<string>;
}

export default function Planner({ data, now, active, cloud, onEdit, onAdd, save, initialView }: Props) {
  const accepted = data.planning ?? emptyPlan();
  const [draft, setDraft] = useState<Draft | undefined>(() =>
    cloud ? undefined : readDraft(data.quickNotes),
  );
  const [undo, setUndo] = useState<Draft>();
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const saving = useRef(false);
  const protectedIds = [
    ...new Set([
      ...active,
      ...(data.castleEconomy?.commitments ?? [])
        .filter((c) => c.date >= planningDate(now, data.settings.daySchedule) && !c.completed && !c.replacementIds)
        .map((c) => c.id),
    ]),
  ];
  const source = sourceKey(data, now, protectedIds);
  const stale = draft && draft.source !== source;
  const ctx = { data, now, protectedIds, plan: draft?.plan ?? accepted, excluded: draft?.excluded ?? [] };

  function change(plan: Planning, excluded = ctx.excluded, base = draft?.source ?? source) {
    if (saving.current) return;
    const next = { plan, excluded, source: base };
    setDraft(next);
    setMessage('');
    setFailure('');
    if (cloud) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify(next));
    } catch {
      setMessage('Draft is in memory only. Keep Plan open until you finalize it.');
    }
  }

  async function commit(next: Draft | undefined, reversing = false) {
    if (!next || saving.current || next.source !== source || cloud) return;
    const clock = new Date();
    const result = applyPlan(data, next, clock, protectedIds);
    if (result === data) {
      setFailure('The day or task list changed. Refresh the preview and check the dates.');
      return;
    }
    saving.current = true;
    setMessage('Saving plan…');
    try {
      const status = await save(data, result);
      if (status !== 'saved') {
        setFailure(
          'Could not save the plan. Your draft is still here. Check storage or resolve the workspace conflict.',
        );
        setMessage('');
        return;
      }
      setUndo(
        reversing
          ? undefined
          : { plan: accepted, source: sourceKey(result, clock, protectedIds), excluded: [] },
      );
      setDraft(undefined);
      discardDraft();
      setFailure('');
      setMessage(reversing ? 'Change undone.' : 'Plan finalized.');
    } catch {
      setFailure(
        'Could not confirm the save. Your draft is still available. Refresh the preview before retrying.',
      );
      setMessage('');
    } finally {
      saving.current = false;
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      {cloud && (
        <p className="p-4 text-sm" role="status">
          Cloud preview only. Changes disappear when you leave Plan.
        </p>
      )}
      <PlanScreen
        initialView={initialView}
        message={message}
        ctx={ctx}
        accepted={accepted}
        dirty={!!draft}
        previewOnly={cloud}
        error={stale ? 'Tasks changed. Refresh your draft.' : failure}
        canUndo={!draft && undo?.source === source}
        onChange={change}
        onRefresh={() => {
          const plan = sanitizePlanning(ctx.plan, data.quickNotes)!;
          change(
            {
              ...plan,
              allocations: plan.allocations.filter(
                (a) =>
                  a.date >= planningDate(now, data.settings.daySchedule) ||
                  accepted.allocations.some((old) => old.taskId === a.taskId && old.date === a.date),
              ),
            },
            ctx.excluded,
            source,
          );
        }}
        onAccept={() => (cloud ? setFailure('Cloud planning is preview only.') : void commit(draft))}
        onUndo={() => void commit(undo, true)}
        onCancel={() => {
          if (saving.current) return;
          if (!cloud) discardDraft();
          setDraft(undefined);
          setFailure('');
          setMessage('Draft discarded.');
        }}
        onEdit={onEdit}
        onAdd={onAdd}
      />
    </div>
  );
}
