import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_SEED_DATA } from '../data/seedData';
import { emptyPlan } from '../utils/planning/types';
import {
  applyRemoteData,
  cloudData,
  DEFAULT_CLOUD_PROJECT,
  editCloudRecord,
  initialCloudRecord,
  readCloudRecord,
  sameSharedData,
  writeCloudRecord,
  clearCloudWorkspaceData,
  type CloudWorkspace,
} from './cloudWorkspace';

const local = { ...DEFAULT_SEED_DATA, planning: emptyPlan() };
assert.equal(
  sameSharedData(DEFAULT_SEED_DATA, local),
  false,
  'plan changes cannot bypass dirty/conflict tracking',
);
assert.equal(editCloudRecord({ data: DEFAULT_SEED_DATA, revision: 'r', dirty: false }, local).dirty, true);
assert.deepEqual(cloudData(local).planning, local.planning);
assert.equal(cloudData(local).syncFormat, 4, 'planning snapshots require a new capability');
assert.equal('planning' in cloudData(DEFAULT_SEED_DATA), false, 'old cloud payloads unchanged');
assert.throws(
  () => initialCloudRecord(null, local),
  /local workspace only/,
  'guest import cannot upload a local plan',
);
const legacy = {
  data: cloudData(DEFAULT_SEED_DATA),
  snapshot: cloudData(DEFAULT_SEED_DATA),
  revision: 'legacy',
};
assert.deepEqual(
  applyRemoteData(local, legacy).data.planning,
  local.planning,
  'missing field never deletes local plan',
);
let mutations = 0;
let snapshot: unknown = cloudData(local);
const client = createClient(DEFAULT_CLOUD_PROJECT.url, DEFAULT_CLOUD_PROJECT.key, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: async (_input, init) => {
      if (init?.method && init.method !== 'GET') mutations++;
      return Response.json([{ revision: 'remote', snapshot }]);
    },
  },
});
const workspace: CloudWorkspace = {
  project: DEFAULT_CLOUD_PROJECT,
  client,
  userId: 'fixture',
  initial: { data: local, revision: 'remote', dirty: true },
};
await assert.rejects(writeCloudRecord(workspace, workspace.initial, 'next'), /local workspace only/);
await assert.rejects(readCloudRecord(client, 'fixture'), /local workspace only/);
await assert.rejects(clearCloudWorkspaceData(workspace, DEFAULT_SEED_DATA), /local workspace only/);
assert.equal(mutations, 0, 'planning cloud hold fails before any mutation');
snapshot = cloudData(DEFAULT_SEED_DATA);
assert(await readCloudRecord(client, 'fixture'), 'ordinary cloud workspace still loads');
console.log('Planning cloud equality, legacy omission preservation and mixed-client rollout hold passed.');
