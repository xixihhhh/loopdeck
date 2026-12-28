import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const docsDir = path.resolve('docs');
const studioAssetsDir = path.join(docsDir, 'studio-assets');
const indexHtmlPath = path.join(docsDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  throw new Error(`[postbuild-pwa] Missing built ${indexHtmlPath}. Run vite build first.`);
}

const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

// Collect every built JS/CSS asset in docs/studio-assets/
const assetSet = new Set();
if (fs.existsSync(studioAssetsDir)) {
  for (const file of fs.readdirSync(studioAssetsDir).sort()) {
    if (/\.(js|css|mjs|wasm)$/i.test(file)) {
      assetSet.add(`./studio-assets/${file}`);
    }
  }
}

// Also parse every script/link studio-assets reference from docs/index.html to guarantee 100% coverage
const refRegex = /(?:src|href)=["'](\.?\/?studio-assets\/[^"']+)["']/g;
for (const match of indexHtml.matchAll(refRegex)) {
  const raw = match[1];
  const normalized = raw.startsWith('./')
    ? raw
    : raw.startsWith('/')
      ? `.${raw}`
      : `./${raw}`;
  assetSet.add(normalized);
}

const builtAssets = Array.from(assetSet).sort();
if (builtAssets.length === 0) {
  throw new Error('[postbuild-pwa] Found 0 built assets in docs/studio-assets/.');
}

const coreAssets = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  ...builtAssets,
];

const buildId = createHash('sha256').update(indexHtml).digest('hex').slice(0, 12);
const swSource = `const CACHE_PREFIX = 'loopdeck-pwa-';
const CACHE_NAME = 'loopdeck-pwa-v0.5.0-sw3-${buildId}';
const CORE_ASSETS = ${JSON.stringify(coreAssets, null, 2)};

// Bypass stale HTTP entries without replacing them if installation fails.
async function precache() {
  const entries = await Promise.all(CORE_ASSETS.map(async (path) => {
    const url = new URL(path, self.registration.scope);
    const response = await fetch(new Request(url, { cache: 'no-store' }));
    const isPage = path === './' || path.endsWith('.html');
    if (response.status !== 200 || response.redirected ||
        (isPage && !response.headers.get('Content-Type')?.includes('text/html'))) {
      throw new Error('Cannot precache ' + path);
    }
    return [path, response];
  }));
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(entries.map(([path, response]) => cache.put(path, response)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  // Never store a deep link, error page or query result over the installed shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'reload' }).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('./index.html')) || offline();
      })
    );
    return;
  }

  // Match this app's cache only. A missing asset must never receive HTML.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(request);
    if (hit) return hit;
    try {
      const response = await fetch(request, { cache: 'reload' });
      if (response.status === 200 && response.type === 'basic' && !response.redirected && !url.search) {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch {
      return offline();
    }
  })());
});

function offline() {
  return new Response('Unavailable offline', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
`;

fs.writeFileSync(path.join(docsDir, 'sw.js'), swSource, 'utf8');
console.log(`[postbuild-pwa] Generated docs/sw.js precaching ${builtAssets.length} built assets:`, builtAssets.join(', '));
