import assert from 'node:assert/strict';
import { prefetchOnIntent } from './prefetchOnIntent';

let calls = 0;
const loader = () => { calls++; };
const handlers = prefetchOnIntent(loader);
handlers.onPointerMove({ movementX: 0, movementY: 0 });
await Promise.resolve();
assert.equal(calls, 0);
handlers.onPointerMove({ movementX: 1, movementY: 0 });
handlers.onFocus();
prefetchOnIntent(loader).onPointerDown();
await Promise.resolve();
assert.equal(calls, 1);
let attempts = 0;
const retry = prefetchOnIntent(async () => {
  if (++attempts === 1) throw new Error('Offline');
});
retry.onFocus();
await new Promise(resolve => setTimeout(resolve, 0));
retry.onPointerDown();
await Promise.resolve();
assert.equal(attempts, 2);
console.log('Intent preloading, deduplication and retry passed.');
