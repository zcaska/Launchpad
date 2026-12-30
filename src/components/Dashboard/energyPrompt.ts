import type { Phase } from '../../utils/planning/types';

export const ENERGY_PROMPT_DELAY = 1200;
export const ENERGY_PROMPT_LIFETIME = 15000;
export const ENERGY_SUBMIT_DELAY = 800;
const storageKey = 'levier_energy_prompt_v1';
const seenThisSession = new Set<string>();
type PromptStorage = Pick<Storage, 'getItem' | 'setItem'>;
const promptKey = (date: string, phase: Phase) => `${date}:${phase}`;

function readSeen(storage?: PromptStorage): string[] {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(storageKey) || '[]');
    return Array.isArray(raw) ? raw.filter((key): key is string => typeof key === 'string') : [];
  } catch { return []; }
}

export function energyPromptSeen(date: string, phase: Phase, storage?: PromptStorage): boolean {
  const key = promptKey(date, phase);
  return seenThisSession.has(key) || readSeen(storage).includes(key);
}

/** Prompt visibility is device-local; saved check-ins remain ordinary workspace data. */
export function markEnergyPromptSeen(date: string, phase: Phase, storage?: PromptStorage): void {
  const key = promptKey(date, phase);
  seenThisSession.add(key);
  try {
    storage?.setItem(storageKey, JSON.stringify([...new Set([...readSeen(storage), key])].slice(-32)));
  } catch { /* Session marker still prevents repeated prompts when storage is unavailable. */ }
}

export interface EnergyDraft { value: number; selectedAt: number }
export function energyDraft(value: number, now: number): EnergyDraft | undefined {
  return Number.isInteger(value) && value >= 1 && value <= 5 ? { value, selectedAt: now } : undefined;
}
export function canSaveEnergyDraft(draft: EnergyDraft | undefined, now: number): draft is EnergyDraft {
  return !!draft && now - draft.selectedAt >= ENERGY_SUBMIT_DELAY;
}
