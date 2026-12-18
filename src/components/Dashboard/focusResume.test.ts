import assert from 'node:assert/strict';
import { readResume, writeResume } from './focusResume';

const globals = globalThis as unknown as { window?: unknown };
const originalWindow = globals.window;
const data = new Map<string, string>();
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => { data.set(key, value); },
  removeItem: (key: string) => { data.delete(key); },
};

try {
  delete globals.window;
  assert.equal(readResume('one'), null);
  writeResume('one', { id: 'a', cue: 'note' });
  globals.window = { sessionStorage: storage };
  assert.equal(readResume('one'), null);
  writeResume('one', { id: 'a', cue: 'x'.repeat(200) });
  assert.deepEqual(readResume('one'), { id: 'a', cue: 'x'.repeat(180) });
  assert.equal(readResume('two'), null);
  const key = [...data.keys()][0];
  data.set(key, '{bad');
  assert.equal(readResume('one'), null);
  data.set(key, JSON.stringify({ id: 1, cue: 'bad' }));
  assert.equal(readResume('one'), null);
  writeResume('one', null);
  assert.equal(data.size, 0);
  globals.window = { get sessionStorage() { throw new Error('denied'); } };
  assert.equal(readResume('one'), null);
  assert.doesNotThrow(() => writeResume('one', { id: 'a', cue: 'note' }));
} finally {
  if (originalWindow === undefined) delete globals.window;
  else globals.window = originalWindow;
}
console.log('Focus resume tests passed');
