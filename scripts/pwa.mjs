import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function createServiceWorker(files) {
  const manifest = files.map(file => typeof file === 'string' ? { path: file, hash: file } : file);
  return `// Generated app-shell cache. API responses and user data are never cached here.
const scope = self.registration.scope;
const contentCacheName = 'launchpad-content:' + scope;
const manifest = ${JSON.stringify(manifest)}.map(file => ({
  url: new URL(file.path, scope).href,
  hash: file.hash,
}));
const blobUrl = hash => new URL('__launchpad_content__/' + hash, scope).href;
const filesByUrl = new Map(manifest.map(file => [file.url, file]));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const content = await caches.open(contentCacheName);
    const uniqueFiles = [...new Map(manifest.map(file => [file.hash, file])).values()];
    for (let offset = 0; offset < uniqueFiles.length; offset += 6) {
      await Promise.all(uniqueFiles.slice(offset, offset + 6).map(async file => {
        const blobKey = blobUrl(file.hash);
        if (await content.match(blobKey)) return;
        const response = await fetch(new Request(file.url, { cache: 'reload' }));
        if (!response || !response.ok) throw new Error('Could not cache app shell: ' + file.url);
        const bytes = await response.clone().arrayBuffer();
        const actualHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
          .map(byte => byte.toString(16).padStart(2, '0')).join('');
        if (actualHash !== file.hash) throw new Error('App shell content changed while installing: ' + file.url);
        await content.put(blobKey, response);
      }));
    }
  })());
  // Existing windows stay on their current worker until the user applies an update.
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const oldCachePrefix = 'launchpad-shell:' + scope + ':';
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(name => name.startsWith(oldCachePrefix))
      .map(name => caches.delete(name)));
    const content = await caches.open(contentCacheName);
    const keep = new Set(manifest.map(file => blobUrl(file.hash)));
    const contentKeys = await content.keys();
    await Promise.all(contentKeys
      .filter(request => !keep.has(request.url))
      .map(request => content.delete(request)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scopeUrl = new URL(scope);
  if (url.origin !== scopeUrl.origin) return;
  const entry = manifest.find(file => file.url === new URL('index.html', scope).href);
  const isEntryNavigation = request.mode === 'navigate' && entry &&
    (url.pathname === scopeUrl.pathname || url.pathname === new URL(entry.url).pathname);
  const file = isEntryNavigation ? entry : filesByUrl.get(url.origin + url.pathname);
  if (!file) return;

  // The complete shell is installed before activation, so navigation never waits on network.
  event.respondWith(caches.open(contentCacheName).then(async cache =>
    (await cache.match(blobUrl(file.hash))) || fetch(request)));
});
`;
}

export function pwaPlugin() {
  let outputDirectory;
  return {
    name: 'launchpad-offline-shell',
    apply: 'build',
    configResolved(config) { outputDirectory = join(config.root, config.build.outDir); },
    async closeBundle() {
      async function list(directory, prefix = '') {
        const entries = await readdir(directory, { withFileTypes: true });
        const groups = await Promise.all(entries.map(entry => entry.isDirectory()
          ? list(join(directory, entry.name), prefix + entry.name + '/')
          : [prefix + entry.name]));
        return groups.flat();
      }
      const paths = (await list(outputDirectory)).filter(file => file !== 'sw.js' && !file.endsWith('.map')).sort();
      const files = await Promise.all(paths.map(async path => ({
        path,
        hash: createHash('sha256').update(await readFile(join(outputDirectory, path))).digest('hex'),
      })));
      await writeFile(join(outputDirectory, 'sw.js'), createServiceWorker(files));
    },
  };
}
