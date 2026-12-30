import { useEffect, useId, useRef, useState } from 'react';
import { ClockCounterClockwise, X } from '@phosphor-icons/react';
import {
  readCloudConflictDrafts,
  removeCloudConflictDraft,
  type CloudWorkspace,
} from '../../services/cloudWorkspace';
import { exportDataAsJson, readLocalConflictDrafts, removeLocalConflictDraft } from '../../utils/storage';
import type { AppData } from '../../types';

const action = 'min-h-9 rounded px-2 font-semibold underline underline-offset-2';

export function WorkspaceRecoveryNotice({ workspace, conflict, data, recoveryVersion }: {
  workspace: CloudWorkspace | null;
  conflict: boolean;
  data: AppData;
  recoveryVersion?: number;
}) {
  const [drafts, setDrafts] = useState<ReturnType<typeof readLocalConflictDrafts>>([]);
  const [error, setError] = useState('');
  const [dismissed, setDismissed] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();

  useEffect(() => {
    const refresh = () => setDrafts(workspace ? readCloudConflictDrafts(workspace) : readLocalConflictDrafts());
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [workspace, conflict, recoveryVersion]);

  const notice = JSON.stringify([conflict, recoveryVersion, drafts.map(draft => draft.key)]);
  if ((!conflict && !drafts.length) || dismissed === notice) return null;

  const removeDraft = (key: string) => {
    if (!window.confirm('Remove this recovery copy from this browser? Keep an exported backup if you still need it.')) return;
    try {
      if (workspace) removeCloudConflictDraft(workspace, key);
      else removeLocalConflictDraft(key);
      setDrafts(current => current.filter(draft => draft.key !== key));
      setError('');
    } catch {
      setError('This browser could not remove the recovery copy.');
    }
  };

  return (
    <div className="relative">
      <span role="status" className="sr-only">Workspace recovery is available.</span>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-serene-primary px-3 py-1.5 text-sm font-medium text-white shadow-xs hover:bg-serene-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-serene-primary">
        <ClockCounterClockwise size={16} aria-hidden="true" /> Recover
      </button>
      <button type="button" aria-label="Dismiss recovery notification" onClick={() => setDismissed(notice)}
        className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full border border-serene-border-light bg-serene-surface-light text-serene-text-primary shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-serene-primary dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary">
        <X size={12} aria-hidden="true" />
      </button>
      <dialog ref={dialog} aria-labelledby={title}
        className="m-auto max-h-[80dvh] w-[min(90vw,32rem)] space-y-3 overflow-auto rounded-2xl border border-serene-border-light bg-serene-surface-light p-5 text-sm text-serene-text-primary shadow-xl backdrop:bg-black/50 dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary">
        <header className="flex items-center justify-between gap-2">
          <h2 id={title} className="text-lg font-semibold">Workspace recovery</h2>
          <button type="button" aria-label="Close workspace recovery" className="grid size-9 place-items-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        {conflict && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert">
              {workspace
                ? 'Another tab saved changes to this browser’s recovery queue. Export this tab’s work before reloading.'
                : 'Another tab saved a newer workspace. Export this tab’s work, then reload to continue with the latest copy.'}
            </p>
            <button type="button" className={action} onClick={() => exportDataAsJson(data)}>Export this tab</button>
          </div>
        )}
        {drafts.length > 0 && (
          <>
            <p>Export a copy to restore it from Settings.</p>
            <ul className="divide-y divide-serene-border-light dark:divide-serene-border-dark">
              {drafts.map(draft => (
                <li key={draft.key} className="flex flex-wrap items-center gap-x-2 py-2">
                  <time dateTime={new Date(draft.savedAt).toISOString()}>{new Date(draft.savedAt).toLocaleString()}</time>
                  {draft.data.planning && <span>Plan revision {draft.data.planning.revision}</span>}
                  {!!draft.data.energy?.length && <span>{draft.data.energy.length} energy {draft.data.energy.length === 1 ? 'check-in' : 'check-ins'}</span>}
                  <button type="button" className={action} onClick={() => exportDataAsJson(draft.data)}>Export copy</button>
                  <button type="button" className={action} onClick={() => removeDraft(draft.key)}>Remove copy</button>
                </li>
              ))}
            </ul>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </div>
  );
}
