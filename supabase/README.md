# LaunchPAD cloud workspaces

Open **Settings** and sign in with the same Levier account on each device. An existing account opens its saved workspace. A new workspace starts with the guest data on the device used to sign in.

## Enable public registration for the shared project

Account creation in the shared project is hidden by default. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), set the production Auth Site URL and allowed redirects, and verify that a non-team email can register, confirm, and sign in. The built-in Supabase mail provider is restricted to team addresses. After verifying delivery, set the GitHub Actions repository variable `LAUNCHPAD_CLOUD_SIGNUP` to `true`, or set `VITE_LAUNCHPAD_CLOUD_SIGNUP=true` at build time on other hosts. This flag controls the LaunchPAD UI. Use the Supabase Auth settings to control registration at the service.

## Sync behavior

### Preparing planning and energy sync

Before allowing a client to save planning or energy to a cloud workspace, apply
[`20261230161100_guard_planning_energy_snapshot.sql`](./migrations/20261230161100_guard_planning_energy_snapshot.sql)
to that specific Supabase project. Apply it after the workspace-table migration.
Run the rollback-only
[`planning_energy_v4_guard.sql`](./tests/planning_energy_v4_guard.sql) in a
staging project after the migration. It checks the guard and explicit reset.

The migration leaves existing workspaces unchanged. Once a workspace is saved
in format 4, the server rejects older clients that try to overwrite it with an
older format. Format 4 requires explicit `planning` and `energy` fields;
`planning: null` and `energy: []` are valid intentional resets. A client must
call `launchpad_planning_energy_v4_ready()` on the connected project before enabling shared planning. Temporary connection failures pause startup and retry. A confirmed unsupported project uses the legacy sync mode. Applying the SQL
alone does not enable client sync or migrate data. Roll out the migration before
releasing clients that write format 4. Keep older device data and backups until
the upgraded clients have reconciled and verified their cloud records.

LaunchPAD syncs finalized plans, commitments, phase settings, energy check-ins, tasks, checklists, castle accountability (state, purchases, and ledger), and growth records. Each browser keeps appearance (light/dark mode), device preferences, scratchpad notes, and OpenRouter credentials in its account-specific cache. Older cloud workspaces retain their previously saved history for first-time recovery on a device. Running timers also stay on the device, and logged time syncs with the task.

An opened workspace keeps an offline copy in this browser and retries on reconnection. Other devices’ changes are checked while the app is visible and when it regains focus. When upgrading, open the updated app on each device with the same account. Existing check-ins from that account's device cache merge by date and phase. Unfinalized drafts stay on the originating device. Conflicting edits retain a recovery copy on the device and use the cloud version for the disputed data. Export that copy from the recovery notice before clearing browser storage.

The Supabase publishable key identifies the project. Supabase Auth and row-level security restrict each workspace row to its owner.
