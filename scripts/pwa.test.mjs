import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash, webcrypto } from 'node:crypto';
import { createServiceWorker } from './pwa.mjs';

const scope = 'https://example.com/LaunchPAD/';
const stores = new Map();
const deleted = [];
const cacheFor = name => {
  if (!stores.has(name)) stores.set(name, new Map());
  const entries = stores.get(name);
  return {
    match: async key => entries.get(typeof key === 'string' ? key : key.url)?.clone(),
    put: async (key, response) => entries.set(typeof key === 'string' ? key : key.url, response.clone()),
    keys: async () => [...entries.keys()].map(url => new Request(url)),
    delete: async key => entries.delete(typeof key === 'string' ? key : key.url),
  };
};
const caches = {
  open: async name => cacheFor(name),
  keys: async () => [...stores.keys()],
  delete: async name => { deleted.push(name); return stores.delete(name); },
};
const digest = text => createHash('sha256').update(text).digest('hex');
const makeWorker = (files, network, workerScope = scope) => {
  const handlers = {};
  let skippedWaiting = false;
  let claimedClients = false;
  vm.runInNewContext(createServiceWorker(files), {
    self: {
      registration: { scope: workerScope },
      skipWaiting: () => { skippedWaiting = true; },
      clients: { claim: async () => { claimedClients = true; } },
      addEventListener: (name, fn) => { handlers[name] = fn; },
    },
    caches, URL, Request, Response, crypto: webcrypto, fetch: network,
  });
  return { handlers, get skippedWaiting() { return skippedWaiting; }, get claimedClients() { return claimedClients; } };
};
const install = async worker => new Promise((resolve, reject) =>
  worker.handlers.install({ waitUntil: promise => promise.then(resolve, reject) }));
const activate = async worker => new Promise((resolve, reject) =>
  worker.handlers.activate({ waitUntil: promise => promise.then(resolve, reject) }));
const dispatch = (worker, path, options = {}) => {
  let response;
  worker.handlers.fetch({
    request: { url: new URL(path, scope).href, method: 'GET', mode: 'cors', ...options },
    respondWith: promise => { response = promise; },
  });
  return response;
};

const original = [
  { path: 'index.html', hash: digest('<html>v1</html>') },
  { path: 'assets/app.js', hash: digest('app-v1') },
];
let requests = [];
const versionOneNetwork = async request => {
  requests.push(request.url);
  return new Response(new URL(request.url).pathname.endsWith('/index.html') ? '<html>v1</html>' : 'app-v1');
};
const v1 = makeWorker(original, versionOneNetwork);
await install(v1);
assert.equal(requests.length, 2, 'first install fetches each unique shell file once');
await caches.open(`launchpad-shell:${scope}:old-release`);
await activate(v1);
assert.equal(v1.claimedClients, true);
assert.deepEqual(deleted, [`launchpad-shell:${scope}:old-release`], 'activation cleans up scoped caches from the previous worker');
const contentCache = `launchpad-content:${scope}`;
await caches.open('another-app-cache');

requests = [];
assert.equal(await (await dispatch(v1, './', { mode: 'navigate' })).text(), '<html>v1</html>');
assert.equal(await (await dispatch(v1, './?view=tasks', { mode: 'navigate' })).text(), '<html>v1</html>');
assert.equal(requests.length, 0, 'cached navigation is immediate and performs no network request');
assert.equal(await (await dispatch(v1, 'assets/app.js')).text(), 'app-v1');
assert.equal(dispatch(v1, 'https://account.supabase.co/rest/v1/tasks'), undefined);
assert.equal(dispatch(v1, 'api/tasks'), undefined);
assert.equal(dispatch(v1, 'assets/app.js', { method: 'POST' }), undefined);
assert.equal(dispatch(v1, '../other/', { mode: 'navigate' }), undefined);

// Identical hashes are deduplicated; only missing, changed bytes are fetched.
const next = [
  original[0],
  { path: 'assets/app.js', hash: digest('app-v2') },
  { path: 'assets/new.css', hash: digest('new-css') },
];
requests = [];
const v2 = makeWorker(next, async request => {
  requests.push(request.url);
  const path = new URL(request.url).pathname;
  if (path.endsWith('/app.js')) return new Response('app-v2');
  if (path.endsWith('/new.css')) return new Response('new-css');
  return new Response('<html>v2</html>');
});
await install(v2);
assert.deepEqual(requests.map(url => new URL(url).pathname).sort(), ['/LaunchPAD/assets/app.js', '/LaunchPAD/assets/new.css']);
assert.equal(await (await dispatch(v1, './', { mode: 'navigate' })).text(), '<html>v1</html>', 'waiting update does not replace the active worker');
await activate(v2);
assert.equal(await (await dispatch(v2, './?view=tasks', { mode: 'navigate' })).text(), '<html>v1</html>');
assert.equal(await (await dispatch(v2, 'assets/app.js')).text(), 'app-v2');
assert.equal(await (await dispatch(v2, 'assets/new.css')).text(), 'new-css');
assert.deepEqual(await caches.keys(), [contentCache, 'another-app-cache'], 'one scoped content cache stores the complete shell');
assert.deepEqual(deleted, [`launchpad-shell:${scope}:old-release`], 'activation removes only the old cache for this app scope');
assert.equal(v2.skippedWaiting, false, 'installation never forces an update into open windows');
v2.handlers.message({ data: { type: 'SKIP_WAITING' } });
assert.equal(v2.skippedWaiting, true, 'the explicit update action can activate the waiting worker');

// An offline or mismatched response rejects installation and is never committed under a trusted hash.
const v3 = makeWorker([...next, { path: 'assets/fail.js', hash: digest('fail') }], async () => { throw new Error('offline'); });
await assert.rejects(install(v3), /offline/);
const bad = makeWorker([{ path: 'index.html', hash: digest('expected') }], async () => new Response('not expected'));
await assert.rejects(install(bad), /content changed/);
assert.equal(await (await dispatch(v2, './', { mode: 'navigate' })).text(), '<html>v1</html>', 'failed updates preserve active cached navigation');

// Missing cached entries fall back to the network without leaving the origin/scope.
const appV2Key = new URL('__launchpad_content__/' + digest('app-v2'), scope).href;
await (await caches.open(contentCache)).delete(appV2Key);
let fallbackRequests = 0;
const v2WithFallback = makeWorker(next, async request => {
  fallbackRequests += 1;
  assert.equal(request.url, new URL('assets/app.js', scope).href);
  return new Response('app-v2 network fallback');
});
assert.equal(await (await dispatch(v2WithFallback, 'assets/app.js')).text(), 'app-v2 network fallback');
assert.equal(fallbackRequests, 1);

const separateScope = 'https://example.com/Other/';
assert.notEqual(contentCache, `launchpad-content:${separateScope}`);
assert.ok(stores.has('another-app-cache'), 'worker never deletes unrelated app caches');

let activeFetches = 0;
let peakFetches = 0;
const boundedFiles = Array.from({ length: 13 }, (_, index) => {
  const body = `bounded-${index}`;
  return { path: `assets/${index}.js`, hash: digest(body) };
});
const bounded = makeWorker(boundedFiles, async request => {
  activeFetches += 1;
  peakFetches = Math.max(peakFetches, activeFetches);
  await new Promise(resolve => setTimeout(resolve, 1));
  activeFetches -= 1;
  const index = Number(new URL(request.url).pathname.match(/\/(\d+)\.js$/)?.[1]);
  return new Response(`bounded-${index}`);
}, separateScope);
await install(bounded);
assert.ok(peakFetches > 1 && peakFetches <= 6, 'install fetches in bounded batches of at most six');
console.log('PWA tests passed: instant navigation, bounded hash reuse, integrity checks, offline update retention, cache-miss fallback, and isolation.');
