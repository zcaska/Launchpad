import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { sep } from 'node:path';

// Run each additional source test in isolation, like the main tsx suites.
const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
const covered = new Set([scripts.test, scripts['test:focus']].join(' ').split(/\s+/));
const files = readdirSync('src', { recursive: true })
  .filter(file => /\.test\.tsx?$/.test(file))
  .map(file => 'src/' + file.split(sep).join('/'))
  .filter(file => !covered.has(file))
  .sort();

const failed = [];
for (const file of files) {
  console.log(file);
  const result = spawnSync(process.execPath, ['--import', 'tsx', file], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) failed.push(file);
}
console.log(`${files.length - failed.length}/${files.length} additional test files passed`);
if (failed.length) {
  console.error('Failed files', failed);
  process.exitCode = 1;
}
