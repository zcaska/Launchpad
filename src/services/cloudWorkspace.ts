import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppData } from '../types';
import { DEFAULT_SEED_DATA } from '../data/seedData';
import { loadAppData, sanitizeAppData } from '../utils/storage';
import { createStorageDraftKey, readStorageDrafts, removeStorageDraft, withStorageLock, writeStorageDraft } from '../utils/storageConflict';

export interface CloudProject {
  name: string;
  url: string;
  key: string;
}

export interface CloudRecord {
  data: AppData;
  revision: string | null;
  dirty: boolean;
  pendingRevision?: string;
  reviewLegacyScope?: boolean;
  // Earlier writes against the same base can still commit after a local edit.
  previousPendingRevisions?: string[];
}

export interface CloudWorkspace {
  project: CloudProject;
  client: SupabaseClient;
  userId: string;
  email?: string;
  initial: CloudRecord;
  cacheBaseline?: string | null;
  // A verified account opened a complete local snapshot; sync must reconcile it.
  openedFromCache?: boolean;
}

export function editCloudRecord(local: CloudRecord, data: AppData): CloudRecord {
  if (local.data === data) return local;
  if (sameSharedData(local.data, data)) return { ...local, data };
  return queueChangedData(local, data);
}

// PostgreSQL JSONB can reorder object keys. Array order is significant.
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => sameValue(value, b[i]));
  }
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  const keys = Object.keys(left).filter(key => left[key] !== undefined);
  return keys.length === Object.keys(right).filter(key => right[key] !== undefined).length
    && keys.every(key => sameValue(left[key], right[key]));
}

export function sameSharedData(a: AppData, b: AppData) {
  return sameValue(cloudData(a), cloudData(b));
}

function queueChangedData(local: CloudRecord, data: AppData): CloudRecord {
  const previous = local.previousPendingRevisions;
  return {
    reviewLegacyScope: local.reviewLegacyScope, revision: local.revision, data, dirty: true,
    previousPendingRevisions: local.pendingRevision ? [...(previous ?? []), local.pendingRevision] : previous,
  };
}

export function prepareCloudWrite(local: CloudRecord) {
  // Reuse a token only while its payload is unchanged.
  return { ...local, pendingRevision: local.pendingRevision ?? crypto.randomUUID() };
}

export type CloudAcknowledgement = { action: 'queue' | 'synced'; record: CloudRecord };

type CloudRevisionDecision =
  | CloudAcknowledgement
  | { action: 'superseded' | 'conflict' | 'download' | 'unchanged' };

export function reconcileCloudRevision(
  local: CloudRecord,
  revision: string,
  source: 'remote' | 'response' = 'remote',
): CloudRevisionDecision {
  const earlierWrite = local.previousPendingRevisions?.includes(revision) === true;
  if (local.pendingRevision === revision || earlierWrite) {
    // Only one write can win the compare-and-swap against this base. Every
    // other pending token from that base is settled when we acknowledge it.
    return { action: earlierWrite ? 'queue' : 'synced', record: { data: local.data, revision, dirty: earlierWrite } };
  }
  if (source === 'response') return { action: 'superseded' };
  if (revision !== local.revision) return { action: local.dirty ? 'conflict' : 'download' };
  return { action: 'unchanged' };
}

export const DEFAULT_CLOUD_PROJECT: CloudProject = {
  name: 'LaunchPAD',
  url: 'https://fontqmojtpbtscudmyzq.supabase.co',
  key: 'sb_publishable_zgHXwkq83H4jx20wUJCXzw_acYW1q9Z',
};

export const CLOUD_PROJECTS_KEY = 'launchpad_cloud_projects_v1';
export const ACTIVE_CLOUD_KEY = 'launchpad_active_cloud_v1';
const TABLE = 'launchpad_workspaces';
export const PLANNING_CLOUD_HOLD = 'Planning is available in the local workspace only. Shared planning is paused until older cloud clients can preserve plans safely. Export this copy before switching workspaces.';

export function validateCloudProject(name: string, address: string, key: string): CloudProject {
  const url = new URL(address.trim());
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)
      || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Enter the HTTPS project URL shown in your Supabase dashboard.');
  }
  const publishableKey = key.trim();
  if (!/^sb_publishable_[\w-]+$/.test(publishableKey)) {
    throw new Error('Enter a publishable key beginning with sb_publishable_.');
  }
  if (!name.trim()) throw new Error('Give the project a name.');
  return { name: name.trim(), url: url.origin, key: publishableKey };
}

export function readCloudProjects(): CloudProject[] {
  try {
    const profiles: CloudProject[] = JSON.parse(localStorage.getItem(CLOUD_PROJECTS_KEY) ?? '[]');
    return [DEFAULT_CLOUD_PROJECT, ...profiles.map(({ name, url, key }) => validateCloudProject(name, url, key))];
  } catch {
    return [DEFAULT_CLOUD_PROJECT];
  }
}

const clients = new Map<string, { key: string; client: Promise<SupabaseClient> }>();

export function getCloudClient(project: CloudProject) {
  const existing = clients.get(project.url);
  if (existing?.key === project.key) return existing.client;
  const client = import('@supabase/supabase-js').then(async ({ createClient }) => {
    if (existing) await (await existing.client).auth.stopAutoRefresh();
    return createClient(project.url, project.key, { auth: { detectSessionInUrl: false } });
  });
  clients.set(project.url, { key: project.key, client });
  return client;
}

type StoredSnapshot = Pick<AppData, 'version' | 'quickNotes'> & Record<string, unknown>;

function cloudSettings(settings: AppData['settings']) {
  const { openRouter: _openRouter, ...shared } = settings;
  return shared;
}

export function cloudData(data: AppData) {
  const { lastBackupTimestamp: _backup, ...gamification } = data.gamification;
  // A pre-retention client must not settle days whose detail was compacted.
  const syncFormat = data.planning ? 4 : data.castleEconomy?.ledgerArchive ? 3 : 2;
  return {
    ...(data.planning ? { planning: data.planning } : {}),
    syncFormat, version: data.version, quickNotes: data.quickNotes,
    castleEconomy: data.castleEconomy ?? null, reflections: data.reflections ?? [],
    growthHistory: data.growthHistory, dailyFocus: data.dailyFocus, gamification,
    personalSources: data.personalSources ?? [],
    completedSuggestions: data.completedSuggestions ?? {},
    settings: cloudSettings(data.settings),
  };
}

function hasCompleteCloudScope(snapshot: StoredSnapshot) {
  return snapshot.syncFormat === 2 || snapshot.syncFormat === 3;
}

function deviceFields(data: AppData) {
  return {
    energy: data.energy,
    settings: data.settings, scratchpadText: data.scratchpadText, folders: data.folders,
    links: data.links, learnedPreferences: data.learnedPreferences,
    starredSuggestions: data.starredSuggestions ?? [],
    lastBackupTimestamp: data.gamification.lastBackupTimestamp,
  };
}

function withDeviceFields(data: AppData, fields: ReturnType<typeof deviceFields>): AppData {
  const { lastBackupTimestamp, ...rest } = fields;
  return { ...data, ...rest, gamification: { ...data.gamification, lastBackupTimestamp } };
}

function validateSnapshot(snapshot: unknown): asserts snapshot is StoredSnapshot {
  if (!snapshot || typeof snapshot !== 'object' || !('version' in snapshot)
      || snapshot.version !== DEFAULT_SEED_DATA.version
      || !('quickNotes' in snapshot) || !Array.isArray(snapshot.quickNotes)) {
    throw new Error('This cloud workspace has an unsupported data format.');
  }
}

function decodeDeviceData(snapshot: unknown) {
  validateSnapshot(snapshot);
  return sanitizeAppData(snapshot, false);
}

function cacheKey(project: CloudProject, userId: string) {
  return `launchpad_cloud_cache_v1:${project.url}:${userId}`;
}

export function readCloudCache(project: CloudProject, userId: string): CloudRecord | null {
  try {
    return decodeCloudCache(localStorage.getItem(cacheKey(project, userId)));
  } catch {
    return null;
  }
}

function decodeCloudCache(raw: string | null, parsed?: CloudRecord & { cacheFormat?: number; device?: ReturnType<typeof deviceFields> }): CloudRecord | null {
  if (!raw) return null;
  try {
    const record = parsed ?? JSON.parse(raw) as CloudRecord & { cacheFormat?: number; device?: ReturnType<typeof deviceFields> };
    if (record.cacheFormat === 3 && !record.dirty && record.device) {
      const data = sanitizeAppData(withDeviceFields(DEFAULT_SEED_DATA, record.device), false);
      return { data, revision: record.revision, dirty: false };
    }
    const data = decodeDeviceData(record.data);
    const legacyCache = record.cacheFormat !== 2 && record.cacheFormat !== 4;
    if (legacyCache) record.reviewLegacyScope = true;
    // Loading can repair older snapshots. A retry of the repaired payload
    // needs a fresh token just like an edit made by the user.
    if (record.pendingRevision && (legacyCache || !sameSharedData(data, record.data))) {
      return queueChangedData(record, data);
    }
    return { ...record, data };
  } catch {
    return null;
  }
}

function serializeCache(record: CloudRecord) {
  return JSON.stringify({ ...record, cacheFormat: record.reviewLegacyScope ? 2 : 4 });
}

/** Device-only and repaired/legacy records cannot supply authoritative startup data. */
export function readStartupCloudCache(raw: string | null): CloudRecord | null {
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw);
    if (stored.cacheFormat !== 4 || stored.dirty !== false || typeof stored.revision !== 'string'
      || !stored.revision || stored.pendingRevision || stored.previousPendingRevisions?.length || stored.reviewLegacyScope) return null;
    const record = decodeCloudCache(raw, stored);
    return record && !record.reviewLegacyScope && sameSharedData(record.data, stored.data) ? record : null;
  } catch { return null; }
}

const cloudDraftPrefix = (workspace: CloudWorkspace) => `${cacheKey(workspace.project, workspace.userId)}:conflict:`;
const stoppedCacheWriters = new WeakSet<CloudWorkspace>();

/** Drop downloaded shared data on sign-out without discarding pending recovery. */
export function stripSyncedSnapshot(workspace: CloudWorkspace): boolean {
  stoppedCacheWriters.add(workspace);
  try {
    const key = cacheKey(workspace.project, workspace.userId);
    const record = decodeCloudCache(localStorage.getItem(key));
    if (record && !record.dirty && !record.reviewLegacyScope) {
      localStorage.setItem(key, JSON.stringify({ cacheFormat: 3, revision: record.revision, dirty: false, device: deviceFields(record.data) }));
    }
    return true;
  } catch { return false; }
}
export function archiveCloudCopy(workspace: CloudWorkspace, data: AppData) {
  return writeStorageDraft(createStorageDraftKey(cloudDraftPrefix(workspace)), data);
}

export function acceptCloudVersion(workspace: CloudWorkspace, local: CloudRecord, remote: RemoteRecord): CloudRecord {
  const downloaded = applyRemoteData(local.data, remote);
  if (!sameSharedData(local.data, downloaded.data) && !archiveCloudCopy(workspace, local.data)) {
    throw new Error('Could not preserve unsynced changes. Free browser storage or export a backup and retry.');
  }
  return { ...downloaded, dirty: !hasCompleteCloudScope(remote.snapshot) };
}
export const readCloudConflictDrafts = (workspace: CloudWorkspace) => readStorageDrafts(cloudDraftPrefix(workspace), decodeDeviceData);
export const removeCloudConflictDraft = (workspace: CloudWorkspace, key: string) => removeStorageDraft(cloudDraftPrefix(workspace), key);

// A change to one preference must not roll back another tab's schedule or
// credentials. Arrays (work days) are a single choice, not a list to union.
function mergeSettings(base: AppData['settings'], local: AppData['settings'], cached: AppData['settings']) {
  const conflict = Symbol();
  function merge(before: unknown, ours: unknown, theirs: unknown): unknown {
    if (sameValue(before, theirs) || sameValue(ours, theirs)) return ours;
    if (sameValue(before, ours)) return theirs;
    if (!ours || !theirs || typeof ours !== 'object' || typeof theirs !== 'object'
      || Array.isArray(ours) || Array.isArray(theirs)) return conflict;
    const previous = (before ?? {}) as Record<string, unknown>;
    const result = { ...ours } as Record<string, unknown>;
    for (const key of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
      const value = merge(previous[key], result[key], (theirs as Record<string, unknown>)[key]);
      if (value === conflict) return conflict;
      Object.defineProperty(result, key, { value, enumerable: true, configurable: true, writable: true });
    }
    return result;
  }
  const result = merge(base, local, cached);
  return result === conflict ? null : result as AppData['settings'];
}

/** Each mounted workspace compares against exactly the cache it opened. */
export function createCloudCacheWriter(workspace: CloudWorkspace) {
  const key = cacheKey(workspace.project, workspace.userId);
  let draftKey = createStorageDraftKey(cloudDraftPrefix(workspace));
  let baseline = workspace.cacheBaseline;
  if (baseline === undefined) {
    try { baseline = localStorage.getItem(key); } catch { /* Online use can continue. */ }
  }
  let savedDeviceData = workspace.initial.data;
  let savedRevision = workspace.initial.revision;
  let mergedDeviceData: AppData | undefined;
  let replacingDeviceData = false;
  let hasDraft = false;
  let lastSavedRecord: CloudRecord | undefined;
  const preserve = (record: CloudRecord): 'conflict' | 'failed' => {
    const saved = writeStorageDraft(draftKey, record.data);
    hasDraft ||= saved;
    return saved ? 'conflict' : 'failed';
  };
  const save = (record: CloudRecord): 'saved' | 'conflict' | 'failed' => {
    if (stoppedCacheWriters.has(workspace)) return record.dirty ? preserve(record) : 'saved';
    try {
      const latest = localStorage.getItem(key);
      if (record === lastSavedRecord && latest === baseline) return 'saved';
      let serialized = serializeCache(record);
      if (baseline === undefined) baseline = latest;
      // Another tab can update the device cache without changing the cloud
      // revision. Rebase a settings edit only on a clean copy of our base.
      const other = latest !== baseline && latest !== serialized && !replacingDeviceData
        && !record.dirty && record.revision === savedRevision
        && !sameValue(record.data.settings, savedDeviceData.settings)
        ? decodeCloudCache(latest) : null;
      const rebase = other && !other.dirty && !other.reviewLegacyScope && other.revision === savedRevision
        ? other.data : undefined;
      if (latest === serialized || latest === baseline || rebase) {
        let nextMergedData: AppData | undefined;
        const previousMerge = rebase ?? (latest === baseline && !replacingDeviceData ? mergedDeviceData : undefined);
        if (previousMerge) {
          const fields = deviceFields(record.data);
          const saved = deviceFields(savedDeviceData);
          const cached = deviceFields(previousMerge);
          for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
            if (sameValue(cached[key], saved[key])) continue;
            if (key === 'settings') {
              const settings = mergeSettings(saved.settings, fields.settings, cached.settings);
              if (!settings) return preserve(record);
              fields.settings = settings;
              continue;
            }
            if (!sameValue(fields[key], saved[key]) && !sameValue(fields[key], cached[key])) return preserve(record);
            Object.assign(fields, { [key]: cached[key] });
          }
          const merged = withDeviceFields(record.data, fields);
          serialized = serializeCache({ ...record, data: merged });
          nextMergedData = merged;
        }
        if (latest !== serialized) localStorage.setItem(key, serialized);
        mergedDeviceData = nextMergedData;
        baseline = serialized;
        savedDeviceData = record.data;
        savedRevision = record.revision;
        lastSavedRecord = record;
        if (hasDraft) {
          removeCloudConflictDraft(workspace, draftKey);
          hasDraft = false;
        }
        replacingDeviceData = false;
        return 'saved';
      }
      // A stale clean tab or a tab that only opened an existing shared
      // pending record has no edits of its own to archive.
      if (record === workspace.initial) return 'saved';
      if (!record.dirty && !replacingDeviceData) {
        const localOnly = (data: AppData) => ({ ...deviceFields(data), settings: data.settings.openRouter });
        if (sameValue(localOnly(savedDeviceData), localOnly(record.data))) {
          const otherTab = decodeCloudCache(latest);
          // Another tab changed only device data on our base. Keep those
          // fields and let an acknowledged task download advance its cache.
          if (otherTab && !otherTab.dirty && otherTab.revision === savedRevision && record.revision !== savedRevision) {
            const mergedFields = deviceFields(otherTab.data);
            mergedFields.settings = { ...record.data.settings, openRouter: otherTab.data.settings.openRouter };
            const merged = { ...record, data: withDeviceFields(record.data, mergedFields) };
            const mergedBaseline = serializeCache(merged);
            localStorage.setItem(key, mergedBaseline);
            baseline = mergedBaseline;
            savedDeviceData = record.data;
            savedRevision = record.revision;
            mergedDeviceData = merged.data;
          }
          return 'saved';
        }
      }
      return preserve(record);
    } catch {
      return 'failed';
    }
  };
  const saveLocked = (record: CloudRecord, isCurrent = () => true) =>
    withStorageLock(key, () => isCurrent() ? save(record) : undefined)
      .catch(() => isCurrent() ? preserve(record) : undefined);
  const beginReplacement = () => {
    if (hasDraft) {
      draftKey = createStorageDraftKey(cloudDraftPrefix(workspace));
      hasDraft = false;
    }
    replacingDeviceData = true;
  };
  return { save, saveLocked, beginReplacement };
}

export function saveCloudCache(workspace: CloudWorkspace, record: CloudRecord): boolean {
  try {
    localStorage.setItem(cacheKey(workspace.project, workspace.userId), serializeCache(record));
    return true;
  } catch {
    return false;
  }
}

export async function readCloudRevision(client: SupabaseClient, userId: string) {
  const { data, error } = await client.from(TABLE).select('revision').eq('user_id', userId)
    .abortSignal(AbortSignal.timeout(10000)).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? String(data.revision) : null;
}

export async function readCloudRecord(client: SupabaseClient, userId: string, unchangedRevision?: string) {
  const query = client.from(TABLE).select('revision,snapshot').eq('user_id', userId);
  if (unchangedRevision) query.neq('revision', unchangedRevision);
  const { data, error } = await query.abortSignal(AbortSignal.timeout(10000)).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  validateSnapshot(data.snapshot);
  const snapshot = data.snapshot;
  // Client-only CAS cannot stop a legacy client dropping an unknown field.
  // Hold shared planning until a server-enforced capability gate is deployed.
  if ('planning' in snapshot || snapshot.syncFormat === 4) throw new Error(PLANNING_CLOUD_HOLD);
  if (snapshot.syncFormat !== undefined && (!hasCompleteCloudScope(snapshot)
    || !('castleEconomy' in snapshot) || !Array.isArray(snapshot.reflections)
    || !snapshot.dailyFocus || !snapshot.gamification || !snapshot.growthHistory)) {
    throw new Error('This cloud workspace has an unsupported progress format.');
  }
  const workspace = sanitizeAppData(snapshot, false);
  if (snapshot.syncFormat === 3 && !workspace.castleEconomy?.ledgerArchive) {
    throw new Error('The cloud workspace has an unreadable ledger archive.');
  }
  return { data: cloudData(workspace), revision: String(data.revision), snapshot };
}

export type RemoteRecord = NonNullable<Awaited<ReturnType<typeof readCloudRecord>>>;

export function applyRemoteData(device: AppData, remote: RemoteRecord): CloudRecord {
  // Legacy rows have no authority over fields outside their client's scope.
  // Current snapshot formats represent every shared field, including a cleared castle.
  const shared = remote.data;
  const snapshot = remote.snapshot;
  const data: AppData = {
    ...device, quickNotes: shared.quickNotes,
    planning: device.planning,
    castleEconomy: 'castleEconomy' in snapshot ? shared.castleEconomy ?? undefined : device.castleEconomy,
    reflections: 'reflections' in snapshot ? shared.reflections : device.reflections,
    personalSources: 'personalSources' in snapshot ? shared.personalSources : device.personalSources,
    completedSuggestions: 'completedSuggestions' in snapshot ? shared.completedSuggestions : device.completedSuggestions,
    dailyFocus: 'dailyFocus' in snapshot ? shared.dailyFocus : device.dailyFocus,
    growthHistory: 'growthHistory' in snapshot ? shared.growthHistory : device.growthHistory,
    gamification: 'gamification' in snapshot
      ? { ...shared.gamification, lastBackupTimestamp: device.gamification.lastBackupTimestamp }
      : device.gamification,
    settings: 'settings' in snapshot && snapshot.settings && typeof snapshot.settings === 'object' && !Array.isArray(snapshot.settings)
      ? { ...shared.settings, openRouter: device.settings.openRouter }
      : device.settings,
  };
  return { data, revision: remote.revision, dirty: false };
}

export const applyRemoteTasks = applyRemoteData;

export function migrateCloudScope(local: CloudRecord, remote: RemoteRecord): CloudRecord | 'conflict' {
  const downloaded = applyRemoteData(local.data, remote);
  // The old cache might have independently edited progress at the same revision.
  if (!sameSharedData(local.data, { ...downloaded.data, quickNotes: local.data.quickNotes })) return 'conflict';
  if (local.dirty && local.revision !== remote.revision && !local.previousPendingRevisions?.includes(remote.revision)
      && !sameValue(local.data.quickNotes, remote.data.quickNotes)) return 'conflict';
  const data = local.dirty ? local.data : downloaded.data;
  return { data, revision: remote.revision, dirty: !hasCompleteCloudScope(remote.snapshot) || !sameSharedData(data, downloaded.data) };
}

export function initialCloudRecord(remote: RemoteRecord | null, copyLocal?: AppData): CloudRecord {
  if (copyLocal?.planning) throw new Error(PLANNING_CLOUD_HOLD);
  let settings = DEFAULT_SEED_DATA.settings;
  try {
    const device = copyLocal ?? loadAppData(false);
    settings = { ...device.settings, openRouter: DEFAULT_SEED_DATA.settings.openRouter };
  } catch {
    // A damaged local workspace can be recovered separately from this account.
  }
  const device = { ...DEFAULT_SEED_DATA, settings };
  if (remote) return applyRemoteData(device, remote);
  const data = copyLocal ? withDeviceFields(copyLocal, deviceFields(device)) : device;
  return { data, revision: null, dirty: true };
}

export function reconcileCloudStartup(workspace: CloudWorkspace, remote: RemoteRecord | null): CloudRecord {
  const cached = workspace.initial;
  if (!remote) {
    if (cached.revision) throw new Error('The cloud workspace is missing. Its pending changes have been preserved.');
    return cached;
  }
  if (cached.reviewLegacyScope) {
    const migrated = migrateCloudScope(cached, remote);
    return migrated === 'conflict' ? acceptCloudVersion(workspace, cached, remote) : migrated;
  }
  const decision = reconcileCloudRevision(cached, remote.revision);
  if ('record' in decision) return decision.record;
  if (decision.action === 'conflict') return acceptCloudVersion(workspace, cached, remote);
  if (cached.dirty) return cached;
  // Expand legacy rows while the cached progress outside their scope is available.
  return { ...applyRemoteData(cached.data, remote), dirty: !hasCompleteCloudScope(remote.snapshot) };
}

export async function openCloudWorkspace(project: CloudProject, { importGuest = false, signal, client: providedClient }: {
  importGuest?: boolean;
  signal?: AbortSignal;
  client?: SupabaseClient;
} = {}): Promise<CloudWorkspace | null> {
  const client = providedClient ?? await getCloudClient(project);
  const { data: { session }, error } = await client.auth.getSession();
  signal?.throwIfAborted();
  if (error) throw error;
  if (!session) return null;
  const userId = session.user.id;
  const importKey = `${cacheKey(project, userId)}:import-guest`;
  let pendingImport = importGuest;
  try {
    if (importGuest) localStorage.setItem(importKey, 'true');
    else pendingImport = localStorage.getItem(importKey) === 'true';
  } catch { /* A blocked browser can still open its cloud account. */ }
  let cacheBaseline: string | null = null;
  try { cacheBaseline = localStorage.getItem(cacheKey(project, userId)); } catch { /* Online use can continue. */ }
  const startupCandidate = !pendingImport ? readStartupCloudCache(cacheBaseline) : null;
  if (startupCandidate) {
    // getSession alone reads untrusted persisted identity. Verify this token
    // before exposing account-scoped data, then check for sign-out/account races.
    const verified = await client.auth.getUser(session.access_token);
    signal?.throwIfAborted();
    if (verified.error) throw verified.error;
    const latestSession = await client.auth.getSession();
    signal?.throwIfAborted();
    if (latestSession.error) throw latestSession.error;
    if (!latestSession.data.session) return null;
    if (verified.data.user?.id !== userId || latestSession.data.session.user.id !== userId) {
      throw new Error('The signed-in account changed while opening this workspace. Try again.');
    }
    const candidateBaseline = cacheBaseline;
    try { cacheBaseline = localStorage.getItem(cacheKey(project, userId)); } catch { cacheBaseline = null; }
    const cached = cacheBaseline === candidateBaseline ? startupCandidate : readStartupCloudCache(cacheBaseline);
    if (cached) return {
      project, client, userId, email: verified.data.user.email,
      initial: cached, cacheBaseline, openedFromCache: true,
    };
  }
  const remote = await readCloudRecord(client, userId);
  signal?.throwIfAborted();
  const latestSession = await client.auth.getSession();
  signal?.throwIfAborted();
  if (latestSession.error) throw latestSession.error;
  if (!latestSession.data.session) return null;
  if (latestSession.data.session.user.id !== userId) {
    throw new Error('The signed-in account changed while opening this workspace. Try again.');
  }
  // A different tab may have saved preferences while the network was slow.
  // Only adopt a newer clean cache for the exact snapshot we just fetched.
  if (remote) {
    try {
      const latest = localStorage.getItem(cacheKey(project, userId));
      if (latest !== cacheBaseline) {
        const updated = decodeCloudCache(latest);
        if (updated && !updated.dirty && !updated.reviewLegacyScope && updated.revision === remote.revision) {
          cacheBaseline = latest;
        }
      }
    } catch { /* Keep the original baseline if storage became unavailable. */ }
  }
  if (remote && pendingImport) {
    try { localStorage.removeItem(importKey); } catch { /* Already uploaded or opened. */ }
  }
  const cached = decodeCloudCache(cacheBaseline);
  if (!cached && cacheBaseline !== null) {
    if (!remote) throw new Error('The cloud workspace is missing and its saved device data is unreadable.');
    // Preserve the raw legacy value before the writer replaces the old record.
    localStorage.setItem(`${cacheKey(project, userId)}:unreadable`, cacheBaseline);
  }
  let guestData: AppData | undefined;
  if (!cached && !remote && pendingImport) guestData = loadAppData(false);
  const workspace: CloudWorkspace = {
    project, client, userId, email: session.user.email,
    initial: cached ?? initialCloudRecord(remote, guestData), cacheBaseline,
  };
  return { ...workspace, initial: reconcileCloudStartup(workspace, remote) };
}

// Compare-and-swap prevents stale devices from overwriting newer edits.
export async function writeCloudRecord(workspace: CloudWorkspace, record: CloudRecord, nextRevision: string, base?: RemoteRecord | null) {
  if (record.data.planning || base?.data.planning || (base && 'planning' in base.snapshot)) throw new Error(PLANNING_CLOUD_HOLD);
  if (base && record.revision !== base.revision) return false;
  return writeSnapshot(workspace, cloudData(record.data), record.revision, nextRevision);
}

async function writeSnapshot(workspace: CloudWorkspace, snapshot: StoredSnapshot, revision: string | null, nextRevision: string) {
  const row = { snapshot, revision: nextRevision };
  const table = workspace.client.from(TABLE);
  const query = revision
    ? table.update(row).eq('user_id', workspace.userId).eq('revision', revision)
    : table.insert({ ...row, user_id: workspace.userId });
  const { data, error } = await query.select('revision').abortSignal(AbortSignal.timeout(10000)).maybeSingle();
  if (error?.code === '23505') return false;
  if (error) throw new Error(error.message);
  return data?.revision === nextRevision;
}

// Clears all data in the cloud workspace record while keeping user account & auth session active.
export async function clearCloudWorkspaceData(
  workspace: CloudWorkspace,
  clearedData: AppData,
  currentRevision?: string | null
): Promise<CloudRecord> {
  if (clearedData.planning) throw new Error(PLANNING_CLOUD_HOLD);
  const nextRevision = crypto.randomUUID();
  const base = await readCloudRecord(workspace.client, workspace.userId);
  if (currentRevision !== undefined && currentRevision !== (base?.revision ?? null)) {
    throw new Error('The workspace changed on another device. Sync and try clearing again.');
  }
  const record = { data: clearedData, revision: base?.revision ?? null, dirty: false };
  if (!await writeSnapshot(workspace, cloudData(clearedData), record.revision, nextRevision)) {
    throw new Error('The workspace changed on another device. Sync and try clearing again.');
  }
  return { ...record, revision: nextRevision };
}
