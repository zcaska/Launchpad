import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('application text is valid UTF-8 without corrupted character sequences', () => {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const damaged = /\uFFFD|\u00C3[\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2010-\u203A\u20AC\u2122]|\u00C2[\u0080-\u00BF]|\u00E2[\u0080-\u009F\u20AC\u02C6]|\u00F0\u0178/;
  function inspect(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) inspect(path);
      else if (/\.(?:tsx?|css|json|html)$/.test(entry.name)) {
        const text = decoder.decode(readFileSync(path));
        assert.ok(!damaged.test(text), `Corrupted text encoding in ${path}`);
      }
    }
  }
  inspect(fileURLToPath(new URL('../src', import.meta.url)));
});
