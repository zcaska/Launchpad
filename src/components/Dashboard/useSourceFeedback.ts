import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RecommendationCandidate } from '../../types';
import { loadSourceFeedback, markSourceFeedback, saveSourceFeedback, sourceFeedbackStorageKey, type SourceFeedback, type SourceFeedbackReason } from '../../utils/sourceFeedback';

function read(scope?: string): SourceFeedback[] {
  try { return loadSourceFeedback(window.localStorage, scope); } catch { return []; }
}

/** Device-only preferences, deliberately outside AppData backups and cloud sync. */
export function useSourceFeedback(workspaceScope?: string) {
  const [state, setState] = useState(() => ({ scope: workspaceScope, feedback: read(workspaceScope) }));
  const feedback = useMemo(() => state.scope === workspaceScope ? state.feedback : read(workspaceScope), [state, workspaceScope]);
  const current = useRef(feedback);
  current.current = feedback;
  const [persistenceError, setPersistenceError] = useState(false);
  useEffect(() => {
    setState({ scope: workspaceScope, feedback: read(workspaceScope) });
    setPersistenceError(false);
    const update = (event: StorageEvent) => {
      if (event.key === sourceFeedbackStorageKey(workspaceScope) || event.key === null) {
        setState({ scope: workspaceScope, feedback: read(workspaceScope) });
      }
    };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [workspaceScope]);
  const commit = useCallback((next: SourceFeedback[]) => {
    current.current = next;
    setState({ scope: workspaceScope, feedback: next });
    try { setPersistenceError(!saveSourceFeedback(window.localStorage, next, workspaceScope)); }
    catch { setPersistenceError(true); }
  }, [workspaceScope]);
  const mark = useCallback((source: RecommendationCandidate, reason: SourceFeedbackReason) => {
    commit(markSourceFeedback(current.current, source, reason));
  }, [commit]);
  const restore = useCallback((key: string) => {
    commit(current.current.filter(item => item.key !== key));
  }, [commit]);
  const clear = useCallback(() => commit([]), [commit]);
  return { feedback, mark, restore, clear, persistenceError };
}
