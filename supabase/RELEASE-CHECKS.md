# Levier multi-user release checks

Run these checks before widening rollout. Results below are for the 31 December 2026 worktree and the existing LaunchPAD production backend. Production inspection used read-only metadata queries and anonymous requests. The disposable database used the repository migrations, PostgreSQL 19 and a local stand-in for the Supabase authenticated identity.

| Scenario | Acceptance check | Result |
| --- | --- | --- |
| Mobile Plan | Day and Week each fit three metrics on one row, with legible values and separated columns | Passed in Orca at 320px for both views and 390px for Week, including a multi-day duration stress case. |
| Large task list | Overloaded days avoid scheduling every impossible candidate and preserve ranking | Passed planning tests. Three local 1,000-task runs with 100 due had median suggestion time of 88 ms before and 6 ms after. This measures one computation. |
| Returning account | A saved provider session selects the right backend. Verify identity before displaying cached account data. Handle sign-out, revocation, and a session change during opening | Passed account service regressions. Anonymous Orca sign-in form shows email and password. Real email delivery and a complete sign-in on two physical devices remain open. |
| Tenant isolation | Guest cannot read workspaces. Account can read and edit its own workspace only. Ownership changes and client-side row deletion fail | Passed disposable database role tests. Live project reports RLS enabled, three policies, no anonymous SELECT and no authenticated DELETE. Anonymous REST and guard requests both returned 401. |
| Production sync configuration | Valid workspace primary key, active format guard and realtime publication | Passed read-only inspection of LaunchPAD. Auth settings show email enabled and confirmation required. |
| Concurrent devices | Only one update from the same base revision succeeds. Independent plan/energy edits converge. A disputed edit keeps its recovery copy | Passed real SQL concurrent-write check and simulated two-device client tests. |
| Lost response, offline edit, storage quota, old cache | Preserve pending data through retries and report storage failure. Older clients cannot downgrade format 4. Missing guard disables shared planning. A transient failure defers startup | Passed cloud workspace, planning migration, format guard, capability and sync scheduling suites. Opening a signed-in workspace after a cold offline start still requires identity verification on reconnect. |
| 1,000 stored accounts | Account-specific insert, read back and commit succeed for every synthetic user; final row count is exact | Passed locally with 16 concurrent workers. Each snapshot contained about 30 KB before compression. Transaction p95 was 216 ms. |
| Dependency advisories | Check the production dependency tree | npm audit --omit=dev reported zero known advisories. |
| Hosted peak and reconnect burst | Ramp 1,000 signed-in clients on production-equivalent compute. Exercise sign-in, realtime subscriptions, concurrent edits, reconnect and retries. Check client latency, delivery lag, error rates, quotas, duplicate writes and final per-account data | Open. LaunchPAD has no listed disposable branch. Local SQL timing excludes Auth, HTTP, realtime, network, and browser rendering. |
| Disaster recovery | Restore a hosted backup to an isolated target, compare workspace revisions, planning and energy, and measure recovery time and data-loss window | Open. LaunchPAD backup listing returned no backup entries and PITR disabled. No hosted restore has been demonstrated. |
| Public registration and operations | Verify external email delivery, password recovery, allowed redirects, rate limits, launch traffic alerts and recovery ownership before enabling public registration | Open. Account creation UI remains controlled by the deployment flag. |

## Reproduce the database checks

Use an empty temporary tools directory with Node installed. Install `embedded-postgres@19.0.0-beta.20` and `pg@8.23.1` there, then copy [workspace-load.mjs](tests/workspace-load.mjs) into that directory. Run `node workspace-load.mjs <absolute-repository-path>`. The script starts and stops a fresh loopback database, applies the migrations, exercises the format guard and account permissions, and measures per-user transactions. It requires port 55498.

Run `npm test`, `npm run test:focus`, `npm run test:pwa`, `npx tsx src/services/cloudSyncSchedule.test.ts` and `npm run build` in the worktree. For hosted checks use the [Supabase production checklist](https://supabase.com/docs/guides/deployment/going-into-prod) and [RLS reference](https://supabase.com/docs/guides/database/postgres/row-level-security).
