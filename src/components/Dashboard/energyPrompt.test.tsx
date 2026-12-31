import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { canSaveEnergyDraft, energyDraft, energyPromptSeen, markEnergyPromptSeen, ENERGY_SUBMIT_DELAY } from './energyPrompt';
import { EnergyCheckIn } from './EnergyCheckIn';
import { EnergyPatterns } from '../Growth/EnergyPatterns';
import type { EnergyEntry } from '../../utils/planning/types';

const records = new Map<string, string>();
const storage = {
  getItem: (key: string) => records.get(key) ?? null,
  setItem: (key: string, value: string) => { records.set(key, value); },
};
assert.equal(energyPromptSeen('2027-01-01', 'morning', storage), false);
markEnergyPromptSeen('2027-01-01', 'morning', storage);
assert.equal(energyPromptSeen('2027-01-01', 'morning', storage), true);
assert.equal(energyPromptSeen('2027-01-01', 'noon', storage), false);
assert.equal(energyPromptSeen('2027-01-02', 'morning', storage), false);
// Simulate a previous page session marker by seeding storage without the in-memory set.
storage.setItem('levier_energy_prompt_v1', JSON.stringify(['2027-01-03:night']));
assert.equal(energyPromptSeen('2027-01-03', 'night', storage), true);
storage.setItem('levier_energy_prompt_v1', '{broken');
assert.equal(energyPromptSeen('2027-01-04', 'morning', storage), false);
markEnergyPromptSeen('2027-01-04', 'morning', storage);
assert.equal(energyPromptSeen('2027-01-04', 'morning', storage), true);
const blockedStorage = { getItem: (): string => { throw Error('blocked'); }, setItem: () => { throw Error('blocked'); } };
markEnergyPromptSeen('2027-01-05', 'noon', blockedStorage);
assert.equal(energyPromptSeen('2027-01-05', 'noon', blockedStorage), true);
for (let day = 1; day <= 28; day++) {
  markEnergyPromptSeen(`2027-02-${String(day).padStart(2, '0')}`, 'morning', storage);
  markEnergyPromptSeen(`2027-02-${String(day).padStart(2, '0')}`, 'night', storage);
}
assert.equal(JSON.parse(storage.getItem('levier_energy_prompt_v1')!).length, 32, 'prompt markers remain bounded');

assert.equal(canSaveEnergyDraft(undefined, 2000), false);
const draft = energyDraft(2, 1000);
assert.ok(draft);
assert.equal(canSaveEnergyDraft(draft, 1000), false, 'rating taps do not immediately submit');
assert.equal(canSaveEnergyDraft(draft, 1000 + ENERGY_SUBMIT_DELAY - 1), false);
assert.equal(canSaveEnergyDraft(draft, 1000 + ENERGY_SUBMIT_DELAY), true);
const revised = energyDraft(5, 1700);
assert.equal(canSaveEnergyDraft(revised, 1800), false, 'revising the selection restarts the guard');
assert.equal(draft.value, 2, 'drafts are independent');
for (const invalid of [0, 6, NaN, Infinity, 2.5]) assert.equal(energyDraft(invalid, 1000), undefined);

const entries: EnergyEntry[] = [20, 21, 22, 23, 24].map(day => ({ date: `2026-12-${day}`, phase: 'morning', value: 4 }));
const snapshot = JSON.stringify(entries);
const patterns = renderToStaticMarkup(<EnergyPatterns entries={entries} today="2026-12-30" />);
assert.match(patterns, /Higher energy/);
assert.doesNotMatch(patterns, /Check-in history|2026-12-20|<select|<button|<form|Reset|5 check-ins/);
assert.equal(JSON.stringify(entries), snapshot, 'display simplification retains all background entries');
const editablePatterns = renderToStaticMarkup(<EnergyPatterns entries={entries} today="2026-12-30" onChange={() => { throw Error('render cannot clear history'); }} />);
assert.match(editablePatterns, /Reset energy history/);
assert.doesNotMatch(editablePatterns, /Check-in history|2026-12-20|<select|<form|Clear history/,
  'summary exposes reset, with clearing deferred until the confirmation action');
assert.doesNotMatch(renderToStaticMarkup(<EnergyPatterns entries={[]} today="2026-12-30" onChange={() => {}} />), /Reset energy history/);
assert.match(renderToStaticMarkup(<EnergyPatterns entries={[]} today="2026-12-30" />), /Check in to see your energy patterns/);
assert.match(renderToStaticMarkup(<EnergyPatterns entries={[]} today="2026-12-30" phase="morning" onChange={() => {}} />), /Check in morning energy/);
assert.doesNotMatch(renderToStaticMarkup(<EnergyPatterns entries={entries.slice(0, 1)} today="2026-12-30" />), /energy-phases/);
const savedCheckin = renderToStaticMarkup(<EnergyCheckIn entries={[{ date: '2026-12-30', phase: 'morning', value: 2 }]} date="2026-12-30" phase="morning" onChange={() => { throw Error('render cannot write'); }} />);
assert.match(savedCheckin, /Change morning energy, currently 2 out of 5/);
assert.doesNotMatch(savedCheckin, /energy-checkin-scale/, 'saved ratings leave a compact reopen action, not a permanent card');
console.log('Energy prompt and summary tests passed');
