import type { AppData } from '../types';
import type { Planning, EnergyEntry } from '../utils/planning/types';
import { mergeCloudEnergy, type EnergyConflict } from './cloudEnergyMerge';

type MigrationResult =
  | { kind: 'ready'; planning: Planning | undefined; energy: EnergyEntry[] }
  | { kind: 'conflict'; planning: boolean; energy: EnergyConflict[] };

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

/**
 * An absent baseline is an initial migration, where the absence of a plan or
 * rating on one device cannot be treated as a deletion. For synchronized
 * records the baseline must be the last acknowledged v4 snapshot, retained
 * across reloads. A genuine conflict returns no merged result.
 */
export function reconcilePlanningAndEnergy(
  baseline: Pick<AppData, 'planning' | 'energy'> | undefined,
  local: Pick<AppData, 'planning' | 'energy'>,
  remote: Pick<AppData, 'planning' | 'energy'>,
): MigrationResult {
  const energy = mergeCloudEnergy(baseline ? baseline.energy ?? [] : undefined, local.energy ?? [], remote.energy ?? []);
  let planning: Planning | undefined;
  let planningConflict = false;
  if (!baseline) {
    planningConflict = !!local.planning && !!remote.planning && !sameValue(local.planning, remote.planning);
    planning = local.planning ?? remote.planning;
  } else if (sameValue(local.planning, remote.planning)) planning = local.planning;
  else if (sameValue(local.planning, baseline.planning)) planning = remote.planning;
  else if (sameValue(remote.planning, baseline.planning)) planning = local.planning;
  else planningConflict = true;
  if (planningConflict || energy.conflicts.length) return { kind: 'conflict', planning: planningConflict, energy: energy.conflicts };
  return { kind: 'ready', planning, energy: energy.entries! };
}
