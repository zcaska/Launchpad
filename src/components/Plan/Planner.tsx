import { useRef, useState } from 'react';
import type { AppData, QuickNote } from '../../types';
import {
  applyPlan,
  cloudPlanningDraftKey,
  discardDraft,
  draftKey,
  readDraft,
  sourceKey,
  type Draft,
  updateCloudDraft,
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
  cloudReady?: boolean;
  cloudScope?: { projectUrl: string; userId: string };
  onEdit: (task: QuickNote) => void;
  onAdd: (date: string) => void;
  save: (expected: AppData, next: AppData) => Promise<string>;
}

export default function Planner({ data, now, active, cloud, cloudReady, cloudScope, onEdit, onAdd, save, initialView }: Props) {
  const accepted = data.planning ?? emptyPlan();
  const storageKey = cloud ? cloudScope && cloudPlanningDraftKey(cloudScope.projectUrl, cloudScope.userId) : draftKey;
  const previewOnly = cloud && (!cloudReady || !storageKey);
  // Compare future writes against exactly the bytes used for the initial preview.
  const [initialRaw] = useState(() => {
    try { return storageKey ? localStorage.getItem(storageKey) : null; }
    catch { return null; }
  });
  const storedDraft = useRef(initialRaw);
  const [draft, setDraft] = useState<Draft | undefined>(() =>
    storageKey ? readDraft(data.quickNotes, storageKey, initialRaw) : undefined,
  );
  const [undo, setUndo] = useState<Draft>();
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const saving = useRef(false);
  const cloudWrites = useRef<Promise<void>>(Promise.resolve());
  const unrecoveredDraft = useRef(!!storedDraft.current && !draft);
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
    if (unrecoveredDraft.current) {
      setMessage('A saved draft could not be restored. It remains on this device; this preview is in memory only.');
      return;
    }
    if (cloud && storageKey) {
      const key = storageKey;
      cloudWrites.current = cloudWrites.current.then(async () => {
        const serialized = JSON.stringify(next);
        const result = await updateCloudDraft(key, storedDraft.current ?? null, serialized);
        if (result === 'saved') storedDraft.current = serialized;
        else setMessage(result === 'conflict' ? 'This draft changed in another tab. Your changes are in memory only; keep this tab open.' : 'Draft is in memory only. Keep Plan open to avoid losing it.');
      });
      return;
    }
    try {
      if (!storageKey) throw new Error('Workspace identity unavailable');
      if (localStorage.getItem(storageKey) !== storedDraft.current) {
        setMessage('This draft changed in another tab. Your changes are in memory only; keep this tab open.');
        return;
      }
      const serialized = JSON.stringify(next);
      localStorage.setItem(storageKey, serialized);
      storedDraft.current = serialized;
    } catch { setMessage('Draft is in memory only. Keep Plan open to avoid losing it.'); }
  }

  async function removeSavedDraft() {
    if (!storageKey || unrecoveredDraft.current) return false;
    if (cloud) {
      await cloudWrites.current;
      if (await updateCloudDraft(storageKey, storedDraft.current ?? null, null) !== 'saved') return false;
    } else {
      try {
        if (localStorage.getItem(storageKey) !== storedDraft.current) return false;
        discardDraft(storageKey);
      } catch { return false; }
    }
    storedDraft.current = null;
    return true;
  }

  async function commit(next: Draft | undefined, reversing = false) {
    if (!next || saving.current || next.source !== source || previewOnly) return;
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
      const removed = reversing || await removeSavedDraft();
      setDraft(undefined);
      setFailure('');
      setMessage(reversing ? 'Change undone.' : !removed
        ? 'Plan finalized. Check this device for a remaining draft.'
        : 'Plan finalized.');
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
      {cloud && (previewOnly || unrecoveredDraft.current) && (
        <p className="p-4 text-sm" role="status">
          {previewOnly && 'Plan sync is unavailable. You can edit a draft on this device until sync is ready.'}
          {unrecoveredDraft.current && ' A saved draft could not be restored and remains on this device.'}
        </p>
      )}
      <PlanScreen
        initialView={initialView}
        message={message}
        ctx={ctx}
        accepted={accepted}
        dirty={!!draft}
        previewOnly={previewOnly}
        error={stale ? 'The plan or tasks changed. Refresh your draft and review the changes before finalizing.' : failure}
        canUndo={!previewOnly && !draft && undo?.source === source}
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
        onAccept={() => void commit(draft)}
        onUndo={() => void commit(undo, true)}
        onCancel={async () => {
          if (saving.current) return;
          saving.current = true;
          const removed = await removeSavedDraft();
          saving.current = false;
          setDraft(undefined);
          setFailure('');
          setMessage(removed ? 'Draft discarded.' : 'Preview discarded. Check this device for a remaining draft.');
        }}
        onEdit={onEdit}
        onAdd={onAdd}
      />
    </div>
  );
}
