/** Run with embedded-postgres and pg installed in an isolated tools directory.
 * Copy this file there, then invoke it with the repository path as its argument.
 * Always starts a disposable loopback PostgreSQL cluster.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Pool } from 'pg';

const repo = path.resolve(process.argv[2] ?? '.');
const port = 55498;
const password = randomUUID();
const db = new EmbeddedPostgres({
  databaseDir: await mkdtemp(path.join(tmpdir(), 'levier-release-')),
  user: 'postgres', password, port, persistent: false,
  postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'wal_level=logical'],
});
await db.initialise();
await db.start();
const pool = new Pool({ host: '127.0.0.1', user: 'postgres', database: 'postgres', password, port, max: 16 });
const ids = Array.from({ length: 1000 }, randomUUID);
const revisions = ids.map(() => randomUUID());
async function asUser(id, check) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role authenticated');
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [id]);
    const result = await check(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
try {
  await pool.query(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated;
    create publication supabase_realtime;
  `);
  const migrations = path.join(repo, 'supabase/migrations');
  for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    await pool.query(await readFile(path.join(migrations, name), 'utf8'));
  }
  await pool.query(await readFile(path.join(repo, 'supabase/tests/planning_energy_v4_guard.sql'), 'utf8'));
  await pool.query('insert into auth.users select unnest($1::uuid[])', [ids]);
  const durations = [];
  let next = 0;
  async function worker() {
    while (next < ids.length) {
      const i = next++;
      const start = performance.now();
      const snapshot = { syncFormat: 4, planning: { owner: ids[i] }, energy: [], notes: 'sample'.repeat(5000) };
      await asUser(ids[i], async client => {
        await client.query('insert into public.launchpad_workspaces values ($1,$2,$3)', [ids[i], revisions[i], snapshot]);
        const { rows } = await client.query('select snapshot from public.launchpad_workspaces where user_id=$1', [ids[i]]);
        assert.deepEqual(rows[0].snapshot, snapshot);
      });
      durations.push(performance.now() - start);
    }
  }
  await Promise.all(Array.from({ length: 16 }, worker));
  durations.sort((a,b) => a-b);
  console.log('1000 distinct accounts, 16 workers, 30 KB snapshots, insert + read + commit p95(ms)', Math.round(durations[949]));
  const table = 'public.launchpad_workspaces';
  await asUser(ids[0], async client => {
    assert.equal((await client.query('select user_id from ' + table)).rowCount, 1);
    assert.equal((await client.query('update ' + table + ' set revision=$1 where user_id=$2', [randomUUID(), ids[1]])).rowCount, 0);
  });
  for (const query of ['delete from ' + table, 'update ' + table + ' set user_id=user_id']) {
    await assert.rejects(asUser(ids[0], client => client.query(query)), { code: '42501' });
  }
  await assert.rejects(asUser(ids[0], client => client.query('insert into ' + table + ' values ($1,$2,$3)', [randomUUID(), randomUUID(), {}])), { code: '42501' });
  const guest = await pool.connect();
  try {
    await guest.query('set role anon');
    for (const query of ['select * from ' + table, 'select public.launchpad_planning_energy_v4_ready()']) {
      await assert.rejects(guest.query(query), { code: '42501' });
    }
  } finally { guest.release(true); }
  const attempts = await Promise.all([0,1].map(() => asUser(ids[0], client =>
    client.query('update ' + table + ' set revision=$1 where user_id=$2 and revision=$3', [randomUUID(), ids[0], revisions[0]]))));
  assert.equal(attempts.reduce((sum, result) => sum + result.rowCount, 0), 1);
  assert.equal((await pool.query('select count(*)::int as n from ' + table)).rows[0].n, 1000);
  console.log('PASS migrations, guard, row isolation, permissions, concurrent revision check and row count.');
} finally {
  await pool.end();
  await db.stop();
}
