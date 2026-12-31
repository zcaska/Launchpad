import { cloudPlanningCapability } from './cloudPlanningCapability';
export { sameValue } from './cloudPlanningMigration';
import { sameValue, reconcilePlanningAndEnergy } from './cloudPlanningMigration';
import { sanitizePlanning } from '../utils/planning/storage';
import { sanitizeEnergy } from '../utils/planning/energy';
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

type PlanningFields = Pick<AppData, 'planning' | 'energy'>;
const planningFields = (data: PlanningFields) => ({ planning: data.planning, energy: data.energy ?? [] });

export interface CloudRecord {
  planningBase?: PlanningFields;
  planningOnly?: boolean;
  pendingPlans?: Record<string, PlanningFields>;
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
  planningReady?: boolean;
}

export function editCloudRecord(local: CloudRecord, data: AppData): CloudRecord {
  if (local.data === data) return local;
  if (sameSharedData(local.data, data)) return { ...local, data };
  return queueChangedData(local, data);
}

export function sameSharedData(a: AppData, b: AppData) {
  return sameValue(cloudData(a, true), cloudData(b, true));
}

function queueChangedData(local: CloudRecord, data: AppData): CloudRecord {
  const previous = local.previousPendingRevisions;
  return {
    planningBase: local.planningBase, pendingPlans: local.pendingPlans,
    planningOnly: (!local.dirty || local.planningOnly === true) && sameValue(cloudData(local.data, false), cloudData(data, false)),
    reviewLegacyScope: local.reviewLegacyScope, revision: local.revision, data, dirty: true,
    previousPendingRevisions: local.pendingRevision ? [...(previous ?? []), local.pendingRevision] : previous,
  };
}

export function prepareCloudWrite(local: CloudRecord, planningReady = false) {
  // Reuse a token only while its payload is unchanged.
  const pendingRevision = local.pendingRevision ?? crypto.randomUUID();
  return { ...local, pendingRevision, ...(planningReady ? {
    pendingPlans: { ...local.pendingPlans, [pendingRevision]: planningFields(local.data) },
  } : {}) };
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
    return { action: earlierWrite ? 'queue' : 'synced', record: {
      data: local.data, revision, dirty: earlierWrite,
      ...(local.pendingPlans?.[revision] ? { planningBase: local.pendingPlans[revision] } : {}),
    } };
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
// A session can outlive an interrupted sign-in before the account pin is written.
// This hint only selects the service. openCloudWorkspace verifies the identity.
export function savedAccountUrl(storage: Pick<Storage, 'getItem'>): string | null {
  const pinned = storage.getItem(ACTIVE_CLOUD_KEY);
  if (pinned) return pinned;
  const ref = new URL(DEFAULT_CLOUD_PROJECT.url).hostname.split('.')[0];
  return storage.getItem(`sb-${ref}-auth-token`) ? DEFAULT_CLOUD_PROJECT.url : null;
}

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

export function cloudData(data: AppData, includePlanning = !!data.planning || !!data.energy?.length) {
  const { lastBackupTimestamp: _backup, ...gamification } = data.gamification;
  // A pre-retention client must not settle days whose detail was compacted.
  const syncFormat = includePlanning ? 4 : data.castleEconomy?.ledgerArchive ? 3 : 2;
  return {
    ...(includePlanning ? { planning: data.planning ?? null, energy: data.energy ?? [] } : {}),
    syncFormat, version: data.version, quickNotes: data.quickNotes,
    castleEconomy: data.castleEconomy ?? null, reflections: data.reflections ?? [],
    growthHistory: data.growthHistory, dailyFocus: data.dailyFocus, gamification,
    personalSources: data.personalSources ?? [],
    completedSuggestions: data.completedSuggestions ?? {},
    settings: cloudSettings(data.settings),
  };
}

function hasCompleteCloudScope(snapshot: StoredSnapshot) {
  return snapshot.syncFormat === 2 || snapshot.syncFormat === 3 || snapshot.syncFormat === 4;
}

function deviceFields(data: AppData) {
  return {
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

function validatePlanningFields(data: AppData) {
  if (!sameValue(data.planning ?? undefined, sanitizePlanning(data.planning, data.quickNotes))
    || !sameValue(data.energy ?? [], sanitizeEnergy(data.energy))) {
    throw new Error('Plan or energy history needs recovery before syncing. The original copy was preserved.');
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
      localStorage.setItem(key, JSON.stringify({ cacheFormat: 3, revision: record.revision, dirty: false, device: { ...deviceFields(record.data), ...(!record.planningBase ? planningFields(record.data) : {}) } }));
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
  if (snapshot.syncFormat !== 4 && ('planning' in snapshot || 'energy' in snapshot)) throw new Error(PLANNING_CLOUD_HOLD);
  if (snapshot.syncFormat !== undefined && (!hasCompleteCloudScope(snapshot)
    || !('castleEconomy' in snapshot) || !Array.isArray(snapshot.reflections)
    || !snapshot.dailyFocus || !snapshot.gamification || !snapshot.growthHistory)) {
    throw new Error('This cloud workspace has an unsupported progress format.');
  }
  const workspace = sanitizeAppData(snapshot, false);
  if (snapshot.syncFormat === 4 && (!sameValue(snapshot.planning, workspace.planning ?? null)
    || !Array.isArray(snapshot.energy) || !sameValue(snapshot.energy, workspace.energy))) {
    throw new Error('This plan or energy history cannot be read safely. Cloud data was left unchanged.');
  }
  if ((snapshot.syncFormat === 3 || (snapshot.castleEconomy as AppData['castleEconomy'])?.ledgerArchive) && !workspace.castleEconomy?.ledgerArchive) {
    throw new Error('The cloud workspace has an unreadable ledger archive.');
  }
  return { data: cloudData(workspace, snapshot.syncFormat === 4), revision: String(data.revision), snapshot };
}

export type RemoteRecord = NonNullable<Awaited<ReturnType<typeof readCloudRecord>>>;

export function applyRemoteData(device: AppData, remote: RemoteRecord): CloudRecord {
  // Legacy rows have no authority over fields outside their client's scope.
  // Current snapshot formats represent every shared field, including a cleared castle.
  const shared = remote.data;
  const snapshot = remote.snapshot;
  const data: AppData = {
    ...device, quickNotes: shared.quickNotes,
    planning: snapshot.syncFormat === 4 ? shared.planning ?? undefined : device.planning,
    energy: snapshot.syncFormat === 4 ? shared.energy : device.energy,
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
  return { data, revision: remote.revision, dirty: false,
    ...(snapshot.syncFormat === 4 ? { planningBase: planningFields(data) } : {}) };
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

function reconcileLegacy(workspace: CloudWorkspace, remote: RemoteRecord | null, cached: CloudRecord): CloudRecord {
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

// Use the same reconciliation for cold opens, realtime notifications and
// retries. A legacy cache has no baseline: its ratings are additions, never
// evidence of a reset. Only a confirmed format-4 write establishes a base.
export function reconcileCloudStartup(workspace: CloudWorkspace, remote: RemoteRecord | null,
  cached = workspace.initial): CloudRecord {
  if (!remote || !workspace.planningReady) {
    if (!workspace.planningReady && (remote?.snapshot.syncFormat === 4 || cached.planningBase)) throw new Error(PLANNING_CLOUD_HOLD);
    return reconcileLegacy(workspace, remote, cached);
  }
  const downloaded = applyRemoteData(cached.data, remote);
  const decision = reconcileCloudRevision(cached, remote.revision);
  if ('record' in decision && downloaded.planningBase) {
    return { ...decision.record, planningBase: downloaded.planningBase };
  }
  if (cached.planningBase && !downloaded.planningBase) throw new Error(PLANNING_CLOUD_HOLD);
  if (cached.revision === remote.revision && cached.planningBase && !cached.reviewLegacyScope) return cached;

  // Keep the existing whole-workspace conflict policy for unrelated edits.
  // Never attach a local allocation to a remotely removed/completed task.
  const stale = cached.revision !== remote.revision;
  const changedElsewhere = !sameValue(cloudData(cached.data, false), cloudData(downloaded.data, false));
  const keepLocal = cached.dirty && !stale && !cached.reviewLegacyScope;
  const target = keepLocal ? cached.data : downloaded.data;
  // A pending pre-upgrade write may have committed while this device was
  // offline. Rebase its later edits onto the acknowledged legacy revision.
  if ('record' in decision && !downloaded.planningBase) {
    return { ...decision.record, dirty: decision.record.dirty || !!cached.data.energy?.length || !!cached.data.planning };
  }
  const merged = reconcilePlanningAndEnergy(cached.planningBase, cached.data, downloaded.planningBase ?? {});
  const conflict = merged.kind === 'conflict'
    || !sameValue(merged.planning, sanitizePlanning(merged.planning, target.quickNotes));
  if (conflict || (changedElsewhere && (cached.reviewLegacyScope || (stale && cached.dirty && !cached.planningOnly)))) {
    if (!archiveCloudCopy(workspace, cached.data)) throw new Error('Cannot preserve a conflicting copy. Export a backup or free browser storage.');
  }
  // Only disputed values use the cloud copy. A collision on one rating
  // must not strand unrelated check-ins or an independent plan in recovery.
  let resolved = merged;
  if (merged.kind === 'conflict') {
    const disputed = (entry: NonNullable<AppData['energy']>[number]) =>
      merged.energy.some(item => item.date === entry.date && item.phase === entry.phase);
    const local = {
      planning: merged.planning ? downloaded.data.planning : cached.data.planning,
      energy: [...(cached.data.energy ?? []).filter(e => !disputed(e)), ...(downloaded.data.energy ?? []).filter(disputed)],
    };
    resolved = reconcilePlanningAndEnergy(cached.planningBase, local, downloaded.planningBase ?? {});
  }
  if (resolved.kind !== 'ready') throw new Error('Review the preserved planning conflict before syncing.');
  const planning = sameValue(resolved.planning, sanitizePlanning(resolved.planning, target.quickNotes))
    ? resolved.planning : target.planning;
  const data = { ...target, planning, energy: resolved.energy };
  const needsUpgrade = !downloaded.planningBase && (!!data.planning || !!data.energy?.length);
  const dirty = needsUpgrade || !hasCompleteCloudScope(remote.snapshot) || !sameSharedData(data, downloaded.data);
  if (keepLocal && dirty && sameSharedData(data, cached.data)) {
    // Old clients may still be retrying this token with a pre-v4 payload.
    return !cached.pendingRevision || cached.pendingPlans?.[cached.pendingRevision] ? cached : queueChangedData(cached, data);
  }
  return { ...downloaded, data, dirty, planningOnly: dirty && !keepLocal && hasCompleteCloudScope(remote.snapshot) };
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
  const planningReady = await cloudPlanningCapability(client);
  signal?.throwIfAborted();
  const importKey = `${cacheKey(project, userId)}:import-guest`;
  let pendingImport = importGuest;
  try {
    if (importGuest) localStorage.setItem(importKey, 'true');
    else pendingImport = localStorage.getItem(importKey) === 'true';
  } catch { /* A blocked browser can still open its cloud account. */ }
  let cacheBaseline: string | null = null;
  try { cacheBaseline = localStorage.getItem(cacheKey(project, userId)); } catch { /* Online use can continue. */ }
  // Do not let startup sanitization silently rewrite an unrecognized branch.
  if (cacheBaseline) {
    let raw;
    try { raw = JSON.parse(cacheBaseline); } catch { /* preserved below */ }
    const source = raw?.cacheFormat === 3 ? raw.device : raw?.data;
    if (source?.energy !== undefined || source?.planning !== undefined) {
      validatePlanningFields({ ...source, quickNotes: source.quickNotes ?? [] });
    }
    if (raw?.planningBase && !planningReady) throw new Error(PLANNING_CLOUD_HOLD);
    if (planningReady && !raw?.planningBase && (source?.energy?.length || source?.planning)) {
      const recoveryKey = cacheKey(project, userId) + ':pre-v4';
      if (!localStorage.getItem(recoveryKey)) localStorage.setItem(recoveryKey, JSON.stringify({
        planning: source.planning, energy: source.energy, revision: raw.revision,
      }));
    }
  }
  const candidate = !pendingImport ? readStartupCloudCache(cacheBaseline) : null;
  const startupCandidate = planningReady && !candidate?.planningBase ? null : candidate;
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
    if (cacheBaseline === candidateBaseline) return {
      project, client, userId, planningReady, email: verified.data.user.email,
      initial: startupCandidate, cacheBaseline, openedFromCache: true,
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
        if (!planningReady && updated && !updated.dirty && !updated.reviewLegacyScope && updated.revision === remote.revision) {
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
  if (!planningReady && guestData?.planning) throw new Error(PLANNING_CLOUD_HOLD);
  const workspace: CloudWorkspace = {
    project, client, userId, planningReady, email: session.user.email,
    initial: cached ?? initialCloudRecord(remote, guestData), cacheBaseline,
  };
  return { ...workspace, initial: reconcileCloudStartup(workspace, remote) };
}

// Compare-and-swap prevents stale devices from overwriting newer edits.
export async function writeCloudRecord(workspace: CloudWorkspace, record: CloudRecord, nextRevision: string, base?: RemoteRecord | null) {
  if (!workspace.planningReady && (record.data.planning || record.planningBase || base?.snapshot.syncFormat === 4)) throw new Error(PLANNING_CLOUD_HOLD);
  if (workspace.planningReady) validatePlanningFields(record.data);
  if (base && record.revision !== base.revision) return false;
  return writeSnapshot(workspace, cloudData(record.data, !!workspace.planningReady), record.revision, nextRevision);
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
  if (clearedData.planning && !workspace.planningReady) throw new Error(PLANNING_CLOUD_HOLD);
  const nextRevision = crypto.randomUUID();
  const base = await readCloudRecord(workspace.client, workspace.userId);
  if (base?.snapshot.syncFormat === 4 && !workspace.planningReady) throw new Error(PLANNING_CLOUD_HOLD);
  if (currentRevision !== undefined && currentRevision !== (base?.revision ?? null)) {
    throw new Error('The workspace changed on another device. Sync and try clearing again.');
  }
  const record = { data: clearedData, revision: base?.revision ?? null, dirty: false };
  if (!await writeSnapshot(workspace, cloudData(clearedData, !!workspace.planningReady), record.revision, nextRevision)) {
    throw new Error('The workspace changed on another device. Sync and try clearing again.');
  }
  return { ...record, revision: nextRevision, ...(workspace.planningReady ? { planningBase: planningFields(clearedData) } : {}) };
}
