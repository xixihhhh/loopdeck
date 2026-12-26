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

const swSource = `const CACHE_NAME = 'loopdeck-pwa-v0.3.1';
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
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests ONLY may fall back to cached app shell (./index.html)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() =>
          caches.match('./index.html').then(
            (cached) =>
              cached ||
              new Response('Offline — LoopDeck cached shell unavailable.', {
                status: 503,
                statusText: 'Service Unavailable',
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
              }),
          ),
        ),
    );
    return;
  }

  // Non-navigation assets: cache-first, NEVER fall back to index.html (return clean 503 offline)
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(
          () =>
            new Response('Offline asset unavailable', {
              status: 503,
              statusText: 'Service Unavailable',
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            }),
        );
    }),
  );
});
`;

fs.writeFileSync(path.join(docsDir, 'sw.js'), swSource, 'utf8');
console.log(`[postbuild-pwa] Generated docs/sw.js precaching ${builtAssets.length} built assets:`, builtAssets.join(', '));
