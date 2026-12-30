// Run after the production build. These limits cover the installed files and
// the opening HTML's direct scripts/styles, independent of browser timings.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = 'dist';
const read = file => readFileSync(join(root, file));
const html = read('index.html').toString();
const opening = [...html.matchAll(/(?:src|href)="\.\/([^"]+\.(?:js|css))"/g)].map(match => match[1]);
assert(opening.some(file => file.endsWith('.js')) && opening.some(file => file.endsWith('.css')));
const gzipBytes = opening.reduce((sum, file) => sum + gzipSync(read(file)).length, 0);
assert(gzipBytes < 270_000, `Opening code and styles grew to ${gzipBytes} gzip bytes`);
const files = readdirSync(root, { recursive: true })
  .filter(file => file !== 'sw.js' && !file.endsWith('.map') && statSync(join(root, file)).isFile());
const installed = files.reduce((sum, file) => sum + statSync(join(root, file)).size, 0);
assert(installed < 4_500_000, `Offline package grew to ${installed} bytes`);
for (const name of ['StarredSitesModal', 'recommender', 'TaskManagementScreen', 'castleTextures']) {
  assert(files.some(file => file.includes(name + '-')), `${name} should remain a separate chunk`);
  assert(!opening.some(file => file.includes(name + '-')), `${name} should load on demand`);
}
console.log(`Startup checks passed. Opening JS and CSS: ${gzipBytes} gzip bytes. Offline files: ${installed} bytes.`);
