import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * A project is compatible only when its server reports the protection trigger
 * installed and enabled. Missing functions, denied access, malformed replies,
 * timeouts and network failures are all treated as unavailable.
 */
export async function cloudPlanningCapability(client: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await client.rpc('launchpad_planning_energy_v4_ready')
      .abortSignal(AbortSignal.timeout(10000));
    return !error && data === true;
  } catch {
    return false;
  }
}
