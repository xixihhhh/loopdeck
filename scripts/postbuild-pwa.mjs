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
const CACHE_NAME = 'loopdeck-pwa-v0.4.0-${buildId}';
const CORE_ASSETS = ${JSON.stringify(coreAssets, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting()),
  );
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
      fetch(request).catch(async () => {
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
      const response = await fetch(request);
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
