import type { AppData } from '../../types';

export const phases = ['morning', 'noon', 'evening', 'night'] as const;
export type Phase = typeof phases[number];
export type EnergyEntry = { date: string; phase: Phase; value: number };

export interface Allocation {
  /** Older plans may omit a phase. Preserve those tasks until the user chooses one. */
  phase?: Phase;
  taskId: string;
  date: string;
  order: number;
  locked: boolean;
}

export interface PlanSnapshot {
  at: number;
  allocations: Allocation[];
}

/** Local minutes from midnight, end exclusive. */
export interface FixedBlock {
  id: string;
  title: string;
  date: string;
  start: number;
  end: number;
}

export interface Planning {
  version: 1;
  revision: number;
  allocations: Allocation[];
  availability: Record<string, number>;
  blocks?: FixedBlock[];
  buffer: number;
  history: PlanSnapshot[];
  dismissed: string[];
}

export interface Context {
  data: AppData;
  plan: Planning;
  now: Date;
  protectedIds: string[];
  excluded: string[];
}

export interface Capacity {
  windows: { start: number; end: number }[];
  slots: { taskId: string; start: number; end: number }[];
  unscheduledIds: string[];
  available: number;
  target: number;
  planned: number;
  required: number;
  shortfall: number;
  reserved: number;
  warnings: string[];
  conflicts: number;
  dueIds: string[];
}

export interface Proposal {
  allocations: Allocation[];
  reasons: Record<string, string>;
  unplaced: Record<string, string>;
}

export function emptyPlan(): Planning {
  return {
    version: 1,
    revision: 0,
    allocations: [],
    availability: {},
    buffer: 20,
    history: [],
    dismissed: [],
  };
}

export function dateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
