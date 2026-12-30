import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AppData } from '../types';
import { cloudPollDelay, createSyncTrigger } from './cloudSyncSchedule';
import {
  reconcileCloudStartup, editCloudRecord, prepareCloudWrite, reconcileCloudRevision, sameSharedData, sameValue,
  readCloudRecord, readCloudRevision, createCloudCacheWriter, writeCloudRecord, clearCloudWorkspaceData,
  type CloudAcknowledgement, type CloudRecord, type CloudWorkspace,
} from './cloudWorkspace';

export function useCloudSync(workspace: CloudWorkspace | null, data: AppData, onDownload: (data: AppData, tasksChanged: boolean) => void) {
  const syncedStatus = workspace?.planningReady ? 'Synced with Supabase' : 'Tasks synced. Plans and energy stay on this device.';
  const current = useRef(workspace?.initial);
  const lastAppData = useRef(data);
  const active = useRef(false);
  const inFlight = useRef(false);
  const syncRequested = useRef(false);
  const [status, setStatus] = useState('Checking cloud workspace…');
  const [attention, setAttention] = useState<string | null>(null);
  const [recoveryVersion, setRecoveryVersion] = useState(0);
  const [cacheError, setCacheError] = useState(false);
  const [cacheConflict, setCacheConflict] = useState(false);
  const [startupReconciled, setStartupReconciled] = useState(!workspace?.openedFromCache);
  const failures = useRef(0);
  const cacheWriteFailed = useRef(false);
  const cachePending = useRef<CloudRecord | undefined>(undefined);
  const cacheWriter = useMemo(() => workspace ? createCloudCacheWriter(workspace) : null, [workspace]);
  const latestWrite = useRef<Promise<'saved' | 'conflict' | 'failed' | undefined> | null>(null);

  const waitForDeviceSave = useCallback(async () => {
    // A sync acknowledgement or another edit may have superseded this write.
    for (;;) {
      const pending = latestWrite.current;
      if (!pending) return 'failed';
      const result = await pending;
      if (pending === latestWrite.current) return result ?? 'failed';
    }
  }, []);

  const persist = useCallback((record: CloudRecord) => {
    current.current = record;
    if (!cacheWriter) return;
    cachePending.current = record;
    const write = cacheWriter.saveLocked(record, () => current.current === record);
    latestWrite.current = write;
    return write.then(result => {
      if (!result) return;
      if (record !== current.current) return;
      cachePending.current = result === 'failed' ? record : undefined;
      const failed = result === 'failed';
      cacheWriteFailed.current = failed;
      setCacheError(failed);
      setCacheConflict(result === 'conflict');
    });
  }, [cacheWriter]);

  useEffect(() => {
    if (!cacheWriter) return;
    const flush = () => {
      const pending = cachePending.current;
      if (pending && pending === current.current) cacheWriter.save(pending);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
    };
  }, [cacheWriter]);

  useLayoutEffect(() => {
    if (!workspace || !current.current) return;
    if (data !== lastAppData.current) {
      lastAppData.current = data;
      const next = editCloudRecord(current.current, data);
      persist(next);
      if (next.dirty) setStatus('Waiting to save to cloud.');
    } else {
      persist(current.current);
    }
  }, [data, persist, workspace]);

  const acceptRecord = useCallback((record: CloudRecord, local: CloudRecord) => {
    persist(record);
    if (!sameSharedData(local.data, record.data)) {
      onDownload(record.data, !sameValue(local.data.quickNotes, record.data.quickNotes));
    }
  }, [onDownload, persist]);

  const sync = useCallback(async () => {
    if (!workspace || !active.current || !current.current) return;
    if (cacheWriteFailed.current) persist(current.current);
    if (inFlight.current) {
      syncRequested.current = true;
      return;
    }
    if (!navigator.onLine) {
      setAttention('Offline. Cloud sync will resume when you reconnect.');
      return;
    }
    inFlight.current = true;
    let reconciled = false;
    let failed = false;
    const finishSave = (acknowledgement: CloudAcknowledgement) => {
      persist(acknowledgement.record);
      if (acknowledgement.action === 'queue') {
        syncRequested.current = true;
        setStatus('Waiting to save to cloud.');
      } else {
        setStatus(syncedStatus);
      }
    };
    try {
      const starting = current.current;
      if (starting.revision && !starting.dirty && !starting.reviewLegacyScope) {
        const revision = await readCloudRevision(workspace.client, workspace.userId);
        if (!active.current) return;
        if (revision === starting.revision && current.current === starting) {
          reconciled = true;
          setAttention(null);
          setStatus(syncedStatus);
          return;
        }
      }
      const remote = await readCloudRecord(workspace.client, workspace.userId);
      if (!active.current) return;
      const local = current.current;
      if (!local) return;
      if (local.revision !== starting.revision) {
        syncRequested.current = true;
        return;
      }
      setAttention(null);
      if (remote) {
        const next = reconcileCloudStartup(workspace, remote, local);
        if (next !== local) {
          if ((local.dirty || local.reviewLegacyScope) && !sameSharedData(local.data, next.data)) {
            setRecoveryVersion(version => version + 1);
          }
          acceptRecord(next, local);
          reconciled = true;
          syncRequested.current = next.dirty;
          setStatus(next.dirty ? 'Waiting to save to cloud.' : syncedStatus);
          return;
        }
      } else if (local.revision) {
        throw new Error('The cloud workspace is missing. You can export the data currently open.');
      }
      reconciled = true;
      if (local.dirty) {
        setStatus('Saving to Supabase…');
        const pending = prepareCloudWrite(local, workspace.planningReady);
        await persist(pending);
        if (!active.current) return;
        if (current.current !== pending) {
          syncRequested.current = true;
          return;
        }
        const written = await writeCloudRecord(workspace, pending, pending.pendingRevision, remote ?? undefined);
        if (!active.current || !current.current) return;
        const decision = reconcileCloudRevision(current.current, pending.pendingRevision, 'response');
        if (decision.action === 'superseded') return;
        if (!written) {
          syncRequested.current = true;
          setStatus('Cloud changed during this save. Checking again…');
          return;
        }
        if ('record' in decision) finishSave(decision);
        return;
      }
      setStatus(syncedStatus);
    } catch (error) {
      failed = true;
      failures.current += 1;
      if (active.current) {
        const message = error instanceof Error ? error.message : 'Connection failed.';
        setAttention(`Cloud sync paused. ${message}`);
      }
    } finally {
      if (reconciled && active.current) {
        if (!failed) failures.current = 0;
        setStartupReconciled(true);
      }
      inFlight.current = false;
      if (syncRequested.current && active.current) {
        syncRequested.current = false;
        queueMicrotask(() => void sync());
      }
    }
  }, [workspace, persist, acceptRecord, syncedStatus]);

  useEffect(() => {
    if (!workspace) return;
    active.current = true;
    void sync();
    let realtimeHealthy = false;
    let disposed = false;
    const trigger = createSyncTrigger(() => { void sync(); });
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') trigger.request();
    };
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) trigger.request();
      timer = setTimeout(poll, cloudPollDelay(realtimeHealthy, failures.current));
    };
    timer = setTimeout(poll, cloudPollDelay(realtimeHealthy, failures.current));
    const onOffline = () => setAttention('Offline. Cloud sync will resume when you reconnect.');
    window.addEventListener('online', syncWhenVisible);
    window.addEventListener('focus', syncWhenVisible);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', syncWhenVisible);
    const channel = workspace.client.channel(`launchpad:${workspace.userId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'launchpad_workspaces',
        filter: `user_id=eq.${workspace.userId}`,
      }, () => { trigger.request(); })
      .subscribe((state) => {
        if (disposed) return;
        realtimeHealthy = state === 'SUBSCRIBED';
        clearTimeout(timer);
        timer = setTimeout(poll, cloudPollDelay(realtimeHealthy, failures.current));
        if (realtimeHealthy) trigger.request();
      });
    return () => {
      disposed = true;
      active.current = false;
      void workspace.client.removeChannel(channel);
      clearTimeout(timer);
      trigger.cancel();
      window.removeEventListener('online', syncWhenVisible);
      window.removeEventListener('focus', syncWhenVisible);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', syncWhenVisible);
    };
  }, [sync, workspace]);

  useEffect(() => {
    if (!workspace || !current.current?.dirty) return;
    const timer = window.setTimeout(() => void sync(), 650);
    return () => window.clearTimeout(timer);
  }, [data, sync, workspace]);

  const saveOnLeave = (next: AppData) => {
    if (!workspace || !current.current) return;
    active.current = false;
    const record = editCloudRecord(current.current, next);
    current.current = record;
    // Exiting can interrupt an asynchronous lock request, so compare the
    // current baseline synchronously and archive a conflicting branch.
    cacheWriter?.save(record);
  };

  const resumeAfterLeave = () => {
    active.current = true;
    void sync();
  };

  const clearCloud = useCallback(async (cleared: AppData) => {
    if (!workspace) return;
    const record = await clearCloudWorkspaceData(workspace, cleared, current.current?.revision);
    cacheWriter?.beginReplacement();
    persist(record);
    lastAppData.current = cleared;
    setAttention(null);
    setStatus('Cloud workspace data cleared');
  }, [cacheWriter, persist, workspace]);

  return { status, attention, cacheError, cacheConflict, recoveryVersion, startupReconciled, sync, saveOnLeave, resumeAfterLeave, clearCloud, waitForDeviceSave };
}
