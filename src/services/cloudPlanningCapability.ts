import type { SupabaseClient } from '@supabase/supabase-js';

/** Enable shared planning only after the server confirms its write guard. */
export async function cloudPlanningCapability(client: SupabaseClient): Promise<boolean> {
  const { data, error, status } = await client.rpc('launchpad_planning_energy_v4_ready')
    .abortSignal(AbortSignal.timeout(10000));
  if (error && (status === 0 || status === 408 || status === 429 || status >= 500)) {
    // Keep the workspace pinned and use the startup retry path. Treating an
    // outage as an older schema could select the wrong persistence mode.
    throw new Error('Network request failed while checking account sync. Please retry.');
  }
  return !error && data === true;
}
