import { phases, type EnergyEntry, type Phase } from './types';
import { isValidLocalDate, parseLocalDate } from '../taskPeriod';

export const ENERGY_PHASES = phases;
export const ENERGY_LABELS = ['Tired', 'Low', 'Okay', 'Good', 'Energized'] as const;

const validDate = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const parts = parseLocalDate(value);
  return !!parts && isValidLocalDate(parts.year, parts.month, parts.day);
};

const validPhase = (value: unknown): value is Phase =>
  ENERGY_PHASES.includes(value as Phase);

/** Keep one explicit rating per local day and phase; the last valid input wins. */
export function sanitizeEnergy(raw: unknown): EnergyEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries = new Map<string, EnergyEntry>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const { date, phase, value } = item;
    if (!validDate(date) || !validPhase(phase) || !Number.isInteger(value) || value < 1 || value > 5) continue;
    entries.set(`${date}:${phase}`, { date, phase, value });
  }
  return [...entries.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || ENERGY_PHASES.indexOf(a.phase) - ENERGY_PHASES.indexOf(b.phase));
}

export function recordEnergy(entries: EnergyEntry[], date: string, phase: Phase, value: number): EnergyEntry[] {
  return sanitizeEnergy([...entries, { date, phase, value }]);
}

export function removeEnergyEntry(entries: EnergyEntry[], date: string, phase: Phase): EnergyEntry[] {
  return sanitizeEnergy(entries).filter(entry => entry.date !== date || entry.phase !== phase);
}

/** Newest day first, with phases in their usual order within a day. */
export function energyHistory(entries: EnergyEntry[]): EnergyEntry[] {
  return sanitizeEnergy(entries).sort((a, b) =>
    b.date.localeCompare(a.date) || ENERGY_PHASES.indexOf(a.phase) - ENERGY_PHASES.indexOf(b.phase));
}

function localDay(date: string): Date {
  const { year, month, day } = parseLocalDate(date)!;
  return new Date(year, month - 1, day, 12);
}

function repeatedValue(entries: EnergyEntry[], minimum: number): number | undefined {
  if (entries.length < minimum) return undefined;
  const values = entries.map(entry => entry.value);
  // A large spread is not a useful tendency. Never turn a noisy history into a rating.
  if (Math.max(...values) - Math.min(...values) > 1) return undefined;
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  // Historical extremes stay conservative; only an explicit check-in can supply 1 or 5.
  return Math.max(2, Math.min(4, Math.round(average)));
}

/**
 * Explicit input wins. Otherwise use repeated recent days for this phase only.
 * No rating is supplied for sparse, stale or inconsistent history.
 */
export function energyFor(entries: EnergyEntry[], date: string, phase: Phase): number | undefined {
  if (!validDate(date) || !validPhase(phase)) return undefined;
  const clean = sanitizeEnergy(entries);
  const explicit = clean.find(entry => entry.date === date && entry.phase === phase);
  if (explicit) return explicit.value;
  const day = localDay(date);
  const cutoff = new Date(day);
  cutoff.setDate(cutoff.getDate() - 56);
  const recentCutoff = new Date(day);
  recentCutoff.setDate(recentCutoff.getDate() - 14);
  const history = clean.filter(entry => entry.phase === phase && entry.date < date && localDay(entry.date) >= cutoff);
  const weekday = history.filter(entry => localDay(entry.date).getDay() === day.getDay());
  // Check freshness and consistency on the same sample. A different weekday
  // cannot refresh old observations or override an inconsistent weekly pattern.
  const weekly = weekday.length >= 4;
  const sample = weekly ? weekday.slice(-8) : history.slice(-14);
  if (!sample.length || localDay(sample[sample.length - 1].date) < recentCutoff) return undefined;
  return repeatedValue(sample, weekly ? 4 : 5);
}

export interface EnergyPattern {
  phase: Phase;
  value?: number;
  count: number;
}

/** Phase summaries use the same conservative history as planning, without today's override. */
export function energyPatterns(entries: EnergyEntry[], date: string): EnergyPattern[] {
  const clean = sanitizeEnergy(entries);
  return ENERGY_PHASES.map(phase => ({
    phase,
    value: energyFor(clean.filter(entry => entry.date !== date), date, phase),
    count: clean.filter(entry => entry.phase === phase && entry.date <= date).length,
  }));
}
