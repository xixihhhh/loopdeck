import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

const scope = 'https://xixihhhh.github.io/loopdeck/';
const prefix = 'loopdeck-pwa-';

it('reloads the shell on upgrade and keeps sibling caches and navigation fallback isolated', async () => {
  const handlers = new Map<string, (event: object) => void>();
  const previous = prefix + 'v0.5.0-cf0322997b54';
  const store = new Set([previous, 'sibling-pwa-v3', 'other-' + prefix + 'old']);
  const entries = new Map<string, string>();
  let online = true;
  const cache = {
    put: async (key: string, response: Response) => { entries.set(key, await response.text()); },
    match: async (key: string) => entries.has(key) ? new Response(entries.get(key)) : undefined,
  };
  runInNewContext(readFileSync('docs/sw.js', 'utf8'), {
    URL, Request, Response,
    self: {
      registration: { scope }, location: new URL(scope),
      clients: { claim: async () => {} }, skipWaiting: async () => {},
      addEventListener: (kind: string, fn: (event: object) => void) => handlers.set(kind, fn),
    },
    caches: {
      open: async (name: string) => { store.add(name); return cache; },
      keys: async () => Array.from(store),
      delete: async (key: string) => store.delete(key),
    },
    fetch: async (req: Request, init?: RequestInit) => {
      if (!online) throw new Error('offline');
      // A still-fresh max-age=600 entry would serve the old, empty document.
      const fresh = req.mode === 'navigate' ? init?.cache === 'reload' : req.cache === 'no-store';
      return new Response(fresh ? req.url : '', { headers: { 'Content-Type': 'text/html' } });
    },
  });

  for (const event of ['install', 'activate']) {
    await new Promise<void>((resolve, reject) => {
      handlers.get(event)!({ waitUntil: (job: Promise<void>) => job.then(resolve, reject) });
    });
  }
  expect([...store]).toEqual(['sibling-pwa-v3', 'other-' + prefix + 'old', expect.stringMatching('^' + prefix + '.*-sw3-')]);
  expect(store.has(previous)).toBe(false);
  expect(entries.get('./')).toBe(scope);
  expect(entries.get('./index.html')).toBe(scope + 'index.html');
  function request(path: string, mode: string, method = 'GET') {
    let response: Promise<Response> | undefined;
    handlers.get('fetch')!({
      request: { url: new URL(path, scope).href, method, mode },
      respondWith: (job: Promise<Response>) => { response = job; },
    });
    return response;
  }
  expect(request('../sibling/', 'navigate')).toBeUndefined();
  expect(request('https://elsewhere.example/loopdeck/', 'navigate')).toBeUndefined();
  expect(request('./action', 'cors', 'POST')).toBeUndefined();
  expect(await (await request('./', 'navigate'))?.text()).toBe(scope);
  online = false;
  for (const path of ['./', './index.html', './?offline=1']) {
    expect(await (await request(path, 'navigate'))?.text()).toBe(scope + 'index.html');
  }
  const missing = await request('./missing.js', 'cors');
  expect(missing?.status).toBe(503);
  expect(missing?.headers.get('content-type')).toMatch(/^text\/plain/);
});

it('rejects a non-HTML shell before replacing a working installation', async () => {
  const handlers = new Map<string, (event: object) => void>();
  const open = vi.fn();
  const skipWaiting = vi.fn();
  runInNewContext(readFileSync('docs/sw.js', 'utf8'), {
    URL, Request, Response, caches: { open },
    self: {
      registration: { scope }, skipWaiting,
      addEventListener: (kind: string, fn: (event: object) => void) => handlers.set(kind, fn),
    },
    fetch: async (req: Request) => new Response('ok', {
      headers: { 'Content-Type': req.url === scope + 'index.html' ? 'text/plain' : 'text/html' },
    }),
  });
  let install!: Promise<void>;
  handlers.get('install')!({ waitUntil: (job: Promise<void>) => { install = job; } });
  await expect(install).rejects.toThrow('Cannot precache ./index.html');
  expect(open).not.toHaveBeenCalled();
  expect(skipWaiting).not.toHaveBeenCalled();
});
