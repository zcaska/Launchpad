import { sanitizeEnergy } from '../utils/planning/energy';
import type { EnergyEntry } from '../utils/planning/types';

export type EnergyConflict = {
  date: EnergyEntry['date'];
  phase: EnergyEntry['phase'];
  local?: EnergyEntry;
  remote?: EnergyEntry;
};

/**
 * Merge by day and phase. An absent baseline means an initial migration, where
 * absence must never be interpreted as a deletion. A conflict returns both
 * values and no merged result, so callers cannot accidentally discard either.
 */
export function mergeCloudEnergy(
  baseline: EnergyEntry[] | undefined,
  local: EnergyEntry[],
  remote: EnergyEntry[],
): { entries: EnergyEntry[]; conflicts: [] } | { entries: undefined; conflicts: EnergyConflict[] } {
  const key = (entry: EnergyEntry) => `${entry.date}:${entry.phase}`;
  const index = (entries: EnergyEntry[]) => {
    if (!Array.isArray(entries) || entries.some(entry => !entry || typeof entry !== 'object'
      || Object.keys(entry).some(field => field !== 'date' && field !== 'phase' && field !== 'value'))) {
      throw new Error('Energy history contains unrecognized data. Preserve the original before resolving it.');
    }
    const clean = sanitizeEnergy(entries);
    if (clean.length !== entries.length) {
      throw new Error('Energy history contains invalid or duplicate entries. Preserve the original before resolving it.');
    }
    return new Map(clean.map(entry => [key(entry), entry]));
  };
  const before = baseline === undefined ? undefined : index(baseline);
  const left = index(local);
  const right = index(remote);
  const keys = new Set([...left.keys(), ...right.keys(), ...(before?.keys() ?? [])]);
  const entries: EnergyEntry[] = [];
  const conflicts: EnergyConflict[] = [];
  for (const id of keys) {
    const original = before?.get(id);
    const ours = left.get(id);
    const theirs = right.get(id);
    let chosen: EnergyEntry | undefined;
    if (!before) {
      if (ours && theirs && ours.value !== theirs.value) {
        conflicts.push({ date: ours.date, phase: ours.phase, local: ours, remote: theirs });
        continue;
      }
      chosen = ours ?? theirs;
    } else if (ours?.value === theirs?.value) chosen = ours;
    else if (ours?.value === original?.value) chosen = theirs;
    else if (theirs?.value === original?.value) chosen = ours;
    else {
      const item = ours ?? theirs ?? original!;
      conflicts.push({ date: item.date, phase: item.phase, local: ours, remote: theirs });
      continue;
    }
    if (chosen) entries.push(chosen);
  }
  if (conflicts.length) return { entries: undefined, conflicts };
  return { entries: sanitizeEnergy(entries), conflicts: [] };
}
