import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractPastedMediaFiles,
  isEditableTarget,
  isInAppWebView,
} from '../src/engine/privacy-audit.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const DOCS = path.join(ROOT, 'docs');

describe('LoopDeck PWA offline SW hardening, WebView guard & global paste', () => {
  it('precaches EVERY built studio-assets JS/CSS bundle referenced in docs/index.html inside docs/sw.js', () => {
    const indexHtml = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
    const swCode = fs.readFileSync(path.join(DOCS, 'sw.js'), 'utf8');

    const refs = Array.from(
      indexHtml.matchAll(/(?:src|href)=["'](\.?\/?studio-assets\/[^"']+\.(?:js|css))["']/g),
      (m) => {
        const raw = m[1];
        return raw.startsWith('./') ? raw : raw.startsWith('/') ? `.${raw}` : `./${raw}`;
      },
    );

    expect(refs.length).toBeGreaterThanOrEqual(2);
    expect(refs.some((r) => r.endsWith('.js'))).toBe(true);
    expect(refs.some((r) => r.endsWith('.css'))).toBe(true);

    for (const ref of refs) {
      expect(swCode, `Expected ${ref} to be precached in docs/sw.js`).toContain(`"${ref}"`);
      const onDisk = path.join(DOCS, ref.replace(/^\.\//, ''));
      expect(fs.existsSync(onDisk), `Expected built asset ${ref} to exist on disk`).toBe(true);
    }

    // Also verify every file in docs/studio-assets/ is listed in CORE_ASSETS
    const builtFiles = fs
      .readdirSync(path.join(DOCS, 'studio-assets'))
      .filter((f) => /\.(js|css|mjs|wasm)$/i.test(f));
    expect(builtFiles.length).toBeGreaterThanOrEqual(2);
    for (const file of builtFiles) {
      expect(swCode).toContain(`"./studio-assets/${file}"`);
    }
  });

  it('guards ./index.html fallback strictly with request.mode === navigate and returns 503 for offline assets', () => {
    const swCode = fs.readFileSync(path.join(DOCS, 'sw.js'), 'utf8');
    expect(swCode).toContain("request.mode === 'navigate'");
    expect(swCode).toContain('status: 503');

    // Split around the non-navigation branch after the navigate block returns
    const nonNavSection = swCode.split("return;\n  }\n")[1] ?? '';
    expect(nonNavSection.length).toBeGreaterThan(20);
    expect(nonNavSection).not.toContain("caches.match('./index.html')");
    expect(nonNavSection).toContain('status: 503');
  });

  it('ships viewport-fit=cover, PWA file_handlers, and branded 404.html', () => {
    const indexHtml = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
    expect(indexHtml).toContain('viewport-fit=cover');

    const manifest = JSON.parse(
      fs.readFileSync(path.join(DOCS, 'manifest.webmanifest'), 'utf8'),
    ) as {
      file_handlers?: Array<{ action: string; accept: Record<string, string[]> }>;
    };
    expect(Array.isArray(manifest.file_handlers)).toBe(true);
    expect(manifest.file_handlers!.length).toBeGreaterThan(0);

    const accept = manifest.file_handlers![0].accept;
    expect(accept['video/*']).toEqual(expect.arrayContaining(['.mp4', '.mov', '.webm']));
    expect(accept['audio/*']).toEqual(expect.arrayContaining(['.mp3', '.wav', '.m4a']));

    const notFoundHtml = fs.readFileSync(path.join(DOCS, '404.html'), 'utf8');
    expect(notFoundHtml).toContain('LoopDeck');
    expect(notFoundHtml).toContain('404');
  });

  it('detects WeChat, XHS, QQ, Weibo, Lark in-app WebViews and ?webview=1 preview flag', () => {
    expect(isInAppWebView('Mozilla/5.0 MicroMessenger/8.0.48', '')).toBe(true);
    expect(isInAppWebView('Mozilla/5.0 XiaoHongShu/8.20', '')).toBe(true);
    expect(isInAppWebView('Mozilla/5.0 xhs_ios', '')).toBe(true);
    expect(isInAppWebView('Mozilla/5.0 QQ/9.0.10', '')).toBe(true);
    expect(isInAppWebView('Mozilla/5.0 Weibo (iPhone)', '')).toBe(true);
    expect(isInAppWebView('Mozilla/5.0 Lark/7.12', '')).toBe(true);
    expect(isInAppWebView('Mozilla/5.0 Chrome/131.0', '?webview=1')).toBe(true);
    expect(isInAppWebView('Mozilla/5.0 Chrome/131.0 Safari/537.36', '')).toBe(false);
    expect(isInAppWebView('Mozilla/5.0 Chrome/131.0 Safari/537.36', '?webview=0')).toBe(false);
  });

  it('guards editable targets and extracts pasted audio/video/session files cleanly', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'textarea' })).toBe(true);
    expect(isEditableTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableTarget({ tagName: 'BODY', isContentEditable: false })).toBe(false);
    expect(isEditableTarget(null)).toBe(false);

    const mp4 = new File([new Uint8Array([0, 1, 2])], 'choreo.mp4', { type: 'video/mp4' });
    const wav = new File([new Uint8Array([0, 1, 2])], 'drums.wav', { type: 'audio/wav' });
    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' });

    const fromFiles = extractPastedMediaFiles({ files: [txt, mp4, wav] });
    expect(fromFiles.map((f) => f.name)).toEqual(['choreo.mp4', 'drums.wav']);

    const fromItems = extractPastedMediaFiles({
      files: [],
      items: [
        { kind: 'string', type: 'text/plain', getAsFile: () => null },
        { kind: 'file', type: 'audio/wav', getAsFile: () => wav },
      ],
    });
    expect(fromItems.map((f) => f.name)).toEqual(['drums.wav']);
  });
});
