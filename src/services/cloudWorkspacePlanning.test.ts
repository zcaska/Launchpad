import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_SEED_DATA } from '../data/seedData';
import { sanitizeAppData } from '../utils/storage';
import { emptyPlan } from '../utils/planning/types';
import {
  applyRemoteData, clearCloudWorkspaceData, cloudData, DEFAULT_CLOUD_PROJECT as project,
  editCloudRecord, openCloudWorkspace, prepareCloudWrite, readCloudConflictDrafts,
  readCloudRecord, reconcileCloudRevision, reconcileCloudStartup, sameSharedData,
  saveCloudCache, stripSyncedSnapshot, writeCloudRecord, type CloudRecord, type CloudWorkspace,
} from './cloudWorkspace';

const date = '2026-12-30';
const morning = { date, phase: 'morning' as const, value: 2 };
const evening = { date, phase: 'evening' as const, value: 5 };
const plan = {
  ...emptyPlan(), revision: 1, availability: { [date]: 120 },
  blocks: [{ id: 'meeting', title: 'Meeting', date, start: 480, end: 540 }],
  allocations: [{ taskId: 'task', date, phase: 'night' as const, order: 0, locked: true }],
  history: [{ at: 1, allocations: [] }], dismissed: ['suggestion'],
};
const seed = sanitizeAppData({
  ...DEFAULT_SEED_DATA,
  quickNotes: [{ id: 'task', text: 'Keep this task', isDone: false, createdAt: 1 }],
  settings: { ...DEFAULT_SEED_DATA.settings, daySchedule: {
    startHour: 6, endHour: 26, phaseStarts: [630, 930, 1230], workDays: [1, 2, 3],
  } },
}, false);
const legacy = cloudData(seed, false);
assert.equal('energy' in legacy || 'planning' in legacy, false);
assert.equal(sameSharedData(seed, { ...seed, planning: plan }), false);
assert.equal(sameSharedData(seed, { ...seed, energy: [morning] }), false);
assert.equal(cloudData(seed, true).planning, null);
assert.deepEqual(cloudData(seed, true).energy, []);
assert.deepEqual(applyRemoteData({ ...seed, planning: plan }, {
  data: legacy, snapshot: legacy, revision: 'legacy',
}).data.planning, plan, 'absence from a legacy snapshot is not a deletion');

// Two device stores share a single simulated PostgREST row. The real SDK
// serializes the requests, including the user and revision filters.
const userId = '61000000-0000-4000-8000-000000000001';
const key = `launchpad_cloud_cache_v1:${project.url}:${userId}`;
let row = { revision: 'legacy', snapshot: legacy };
let ready = false;
let mutations = 0;
function device() {
  const cache = new Map<string, string>();
  let full = false;
  const client = createClient(project.url, project.key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === '/rest/v1/rpc/launchpad_planning_energy_v4_ready') return Response.json(ready);
      assert.equal(url.pathname, '/rest/v1/launchpad_workspaces');
      assert.equal(url.searchParams.get('user_id'), `eq.${userId}`);
      if (init?.method === 'PATCH') {
        if (url.searchParams.get('revision') !== `eq.${row.revision}`) return Response.json([]);
        row = JSON.parse(String(init.body));
        mutations++;
      } else assert.equal(init?.method, 'GET');
      return Response.json([row]);
    } },
  });
  const user = { id: userId };
  Object.assign(client.auth, {
    getSession: async () => ({ data: { session: { user, access_token: 'fixture-token' } }, error: null }),
    getUser: async () => ({ data: { user }, error: null }),
  });
  function activate() {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (k: string) => cache.get(k) ?? null,
      setItem: (k: string, value: string) => {
        if (full) throw new DOMException('Storage full', 'QuotaExceededError');
        cache.set(k, value);
      },
      removeItem: (k: string) => cache.delete(k),
      get length() { return cache.size; },
      key: (i: number) => [...cache.keys()][i] ?? null,
    } });
  }
  async function open() {
    activate();
    const workspace = await openCloudWorkspace(project, { client });
    assert(workspace);
    assert.equal(workspace.planningReady, ready);
    if (workspace.openedFromCache) {
      workspace.initial = reconcileCloudStartup(workspace, await readCloudRecord(client, userId));
    }
    return workspace;
  }
  return { activate, cache, open, quotaExceeded: (value: boolean) => { full = value; } };
}

async function publish(workspace: CloudWorkspace, record: CloudRecord) {
  assert.equal(record.dirty, true, 'sync must notice a change to shared data');
  const pending = prepareCloudWrite(record, workspace.planningReady);
  const base = await readCloudRecord(workspace.client, userId);
  assert.equal(reconcileCloudStartup(workspace, base, record), record,
    'the sync loop must reach the write instead of repeatedly re-queuing the same edit');
  assert.equal(await writeCloudRecord(workspace, pending, pending.pendingRevision, base), true);
  const result = reconcileCloudRevision(pending, pending.pendingRevision, 'response');
  assert(result.action === 'synced');
  assert.deepEqual(result.record.planningBase?.energy, record.data.energy);
  assert(saveCloudCache(workspace, result.record));
  return result.record;
}

const laptop = device(), phone = device();
const unsupported = await laptop.open();
await assert.rejects(writeCloudRecord(unsupported, editCloudRecord(unsupported.initial, { ...seed, planning: plan }), 'blocked'));
assert.equal(mutations, 0, 'a missing server guard blocks plan writes');

// Legacy sign-out kept ratings in a device-only cache. A second device
// can have different ratings at the very same cloud revision.
ready = true;
laptop.cache.set(key, JSON.stringify({ cacheFormat: 3, revision: 'legacy', dirty: false,
  device: { energy: [morning], settings: seed.settings, scratchpadText: 'private' } }));
phone.cache.set(key, JSON.stringify({ cacheFormat: 4, revision: 'legacy', dirty: false,
  data: { ...seed, energy: [evening] } }));
const first = await laptop.open();
assert.deepEqual(first.initial.data.energy, [morning]);
assert(first.initial.dirty, 'a legacy rating must upload even if no task changed');
const saved = await publish(first, editCloudRecord(first.initial, { ...first.initial.data, planning: plan }));
assert.equal(row.snapshot.syncFormat, 4);
assert.deepEqual(row.snapshot.energy, [morning]);
assert.equal('scratchpadText' in row.snapshot, false);
assert.equal('openRouter' in row.snapshot.settings, false);
const second = await phone.open();
assert.deepEqual(second.initial.data.energy, [morning, evening]);
assert.deepEqual(second.initial.data.planning, plan);
assert.deepEqual(second.initial.data.settings.daySchedule, seed.settings.daySchedule);
assert.deepEqual(second.initial.data.quickNotes, seed.quickNotes);
const merged = await publish(second, second.initial);
const pending = prepareCloudWrite(editCloudRecord(merged, { ...merged.data, energy: [evening] }), true);
const queued = editCloudRecord(pending, { ...pending.data, energy: [] });
const acknowledged = reconcileCloudRevision(queued, pending.pendingRevision);
assert(acknowledged.action === 'queue');
assert.deepEqual(acknowledged.record.planningBase?.energy, [evening], 'an old acknowledgement uses the payload it actually wrote');
assert.deepEqual(acknowledged.record.data.energy, []);
laptop.activate();
assert.equal(await writeCloudRecord(first, saved, 'stale'), false, 'stale updates cannot replace merged history');
const refreshed = await laptop.open();
assert.deepEqual(refreshed.initial.data.energy, [morning, evening]);
assert.deepEqual(refreshed.initial.data.planning, plan);
assert.equal(refreshed.initial.data.scratchpadText, 'private');
const revised = { ...plan, buffer: 25, revision: 2 };
const revision = editCloudRecord(refreshed.initial, { ...refreshed.initial.data, planning: revised });
assert(saveCloudCache(refreshed, revision));
phone.activate();
const night = { date, phase: 'night' as const, value: 1 };
const ratings = [morning, evening, night];
await publish(second, editCloudRecord(merged, { ...merged.data, energy: ratings }));
const combined = await laptop.open();
assert.deepEqual(combined.initial.data.planning, revised, 'a concurrent check-in keeps the offline plan edit');
assert.deepEqual(combined.initial.data.energy, ratings);
const committed = await publish(combined, combined.initial);
const competingPlan = { ...plan, revision: 2, buffer: 30 };
const contested = editCloudRecord(merged, { ...merged.data, planning: competingPlan });
phone.activate();
const resolved = reconcileCloudStartup(second, await readCloudRecord(second.client, userId), contested);
assert.deepEqual(resolved.data.planning, revised, 'keep the accepted remote plan on divergent edits');
assert(readCloudConflictDrafts(second).some(draft => draft.data.planning?.buffer === competingPlan.buffer),
  'the competing plan remains recoverable on the device that edited it');
const currentPhone = await phone.open();
assert.deepEqual(currentPhone.initial.data.planning, revised);
assert.deepEqual(currentPhone.initial.data.energy, ratings);

// One disputed check-in should not block another date or a plan edit.
const extra = { ...night, date: '2026-12-31' };
const branch = editCloudRecord(committed, { ...committed.data, planning: plan, energy: [{ ...morning, value: 1 }, evening, night, extra] });
const remoteEdit = cloudData({ ...committed.data, energy: [{ ...morning, value: 3 }, evening, night] }, true);
const partial = reconcileCloudStartup(combined, { data: remoteEdit, snapshot: remoteEdit, revision: 'rival' }, branch);
assert.deepEqual(partial.data.energy, [...remoteEdit.energy!, extra]);
assert.deepEqual(partial.data.planning, plan);
assert(partial.dirty);

// A reset and a concurrent edit to the same entry cannot both win. The
// offline branch must remain recoverable even after a restart.
const changed = { ...morning, value: 4 };
laptop.activate();
const offline = editCloudRecord(committed, { ...committed.data, energy: [changed, evening, night] });
assert(saveCloudCache(combined, offline));
phone.activate();
const reset = await publish(currentPhone, editCloudRecord(currentPhone.initial, { ...currentPhone.initial.data, energy: [] }));
const originalCache = laptop.cache.get(key);
laptop.quotaExceeded(true);
await assert.rejects(laptop.open(), /preserve|storage/i);
assert.equal(laptop.cache.get(key), originalCache, 'an unavailable conflict archive must not consume the pending edit');
laptop.quotaExceeded(false);
const recovered = await laptop.open();
assert.deepEqual(recovered.initial.data.energy, []);
assert(readCloudConflictDrafts(recovered).some(draft => draft.data.energy?.[0]?.value === changed.value));
assert.deepEqual(row.snapshot.energy, []);
assert(saveCloudCache(recovered, recovered.initial));
assert(stripSyncedSnapshot(recovered));
const reopened = await laptop.open();
assert.deepEqual(reopened.initial.data.energy, [], 'sign-out cannot resurrect deleted ratings');
assert.deepEqual(reopened.initial.data.planning, revised);

phone.activate();
await clearCloudWorkspaceData(currentPhone, DEFAULT_SEED_DATA, reset.revision);
assert.equal(row.snapshot.syncFormat, 4, 'an explicit clear keeps downgrade protection');
assert.equal(row.snapshot.planning, null);
assert.deepEqual(row.snapshot.energy, []);
const cleared = await laptop.open();
assert.equal(cleared.initial.data.planning, undefined);
assert.deepEqual(cleared.initial.data.energy, []);

// Sanitizers are allowed to repair local input, but a cloud round trip
// must never silently turn malformed storage into a legitimate deletion.
const writes = mutations;
await assert.rejects(clearCloudWorkspaceData(unsupported, DEFAULT_SEED_DATA),
  'a client without the capability cannot clear a protected workspace');
row.snapshot = { ...row.snapshot, energy: [morning, morning] };
await assert.rejects(readCloudRecord(first.client, userId), /cannot be read|energy/i);
row.snapshot = { ...row.snapshot, energy: [], planning: plan };
await assert.rejects(readCloudRecord(first.client, userId), /cannot be read|plan/i);
assert.equal(mutations, writes);
console.log('Cloud planning rollout, two-device migration, stale writes, conflict recovery and reset passed.');
