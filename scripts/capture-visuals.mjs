import { createServer } from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FFMPEG = '/opt/homebrew/bin/ffmpeg';
const DOCS_DIR = resolve(process.cwd(), 'docs');
const ASSETS_DIR = join(DOCS_DIR, 'assets');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function startStaticServer() {
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const rawUrl = (req.url || '/').split('?')[0];
      const rel = normalize(decodeURIComponent(rawUrl === '/' ? '/index.html' : rawUrl)).replace(
        /^(\.\.(\/|\\|$))+/,
        ''
      );
      let filePath = resolve(DOCS_DIR, `.${rel.startsWith('/') ? rel : `/${rel}`}`);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, 'index.html');
      }
      if (!existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(readFileSync(filePath));
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({ server, port: addr.port });
    });
  });
}

async function launchChrome(userDataDir) {
  const proc = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      '--use-mock-keychain',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-default-apps',
      '--disable-extensions',
      '--disable-sync',
      '--hide-scrollbars',
      '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const wsUrl = await new Promise((resolveUrl, rejectUrl) => {
    let stderr = '';
    const timeout = setTimeout(() => {
      rejectUrl(new Error(`Timed out waiting for Chrome DevTools WS. stderr:\n${stderr}`));
    }, 12000);

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        resolveUrl(match[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timeout);
      rejectUrl(new Error(`Chrome exited early (${code}). stderr:\n${stderr}`));
    });
  });

  return { proc, wsUrl };
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    this.ws.close();
  }
}

async function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  return new CdpClient(ws);
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function buildIconHtml(size) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; width: ${size}px; height: ${size}px; overflow: hidden; background: #09090B; }
  svg { width: ${size}px; height: ${size}px; display: block; }
</style>
</head>
<body>
  <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="32" height="32" rx="6" fill="#09090B"/>
    <rect x="1" y="1" width="30" height="30" rx="5.2" stroke="#27272E" stroke-width="1"/>
    <path d="M6 10v12M26 10v12M6 10h3M6 22h3M26 10h-3M26 22h-3" stroke="#F4F4F5" stroke-width="2" stroke-linecap="square"/>
    <path d="M11 16h2v-4h2v8h2v-6h2v4h2" stroke="#F97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
</body>
</html>`;
}

function buildSocialPreviewHtml(obsidianDataUri) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px; height: 640px; background: #09090B; color: #F4F4F5;
    font-family: 'Space Grotesk', 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
    overflow: hidden; display: grid; grid-template-columns: 492px 1fr; border: 1px solid #222226;
  }
  .mono { font-family: 'JetBrains Mono', 'SF Mono', ui-monospace, monospace; font-variant-numeric: tabular-nums; }
  .left {
    padding: 44px 40px 40px 44px; display: flex; flex-direction: column;
    justify-content: space-between; border-right: 1px solid #222226; background: #0D0D10;
  }
  .top-row { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .mark {
    width: 40px; height: 40px; border-radius: 7px; background: #141418;
    border: 1px solid #2D2D34; display: grid; place-items: center;
  }
  .badge {
    font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: #22C55E;
    background: rgba(34, 197, 94, 0.12); border: 1px solid rgba(34, 197, 94, 0.45);
    padding: 4px 10px; border-radius: 4px;
  }
  .title-block h1 { font-size: 54px; line-height: 1.02; letter-spacing: -0.035em; font-weight: 700; margin-bottom: 8px; }
  .title-block .zh { font-size: 22px; color: #F97316; font-weight: 600; margin-bottom: 18px; letter-spacing: 0.02em; }
  .title-block p { font-size: 16px; line-height: 1.48; color: #A1A1AA; }
  .specs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 22px; }
  .spec-cell { padding: 10px 12px; background: #121216; border: 1px solid #222226; border-radius: 5px; }
  .spec-k { font-size: 10px; color: #71717A; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 4px; }
  .spec-v { font-size: 13px; font-weight: 700; color: #F4F4F5; }
  .spec-v span { color: #F97316; }
  .footer {
    display: flex; align-items: center; justify-content: space-between;
    padding-top: 16px; border-top: 1px solid #222226; font-size: 12px; color: #71717A;
  }
  .footer strong { color: #F4F4F5; }
  .right {
    position: relative; background: #09090B; padding: 28px 28px 28px 24px;
    display: flex; flex-direction: column; justify-content: center; gap: 14px;
  }
  .frame-bar { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #71717A; }
  .dots { display: flex; gap: 6px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #27272E; }
  .dot.o { background: #F97316; }
  .dot.g { background: #22C55E; }
  .shot-wrap {
    border-radius: 8px; overflow: hidden; border: 1px solid #2D2D34;
    background: #111114; box-shadow: 0 22px 50px rgba(0, 0, 0, 0.72);
  }
  .shot-wrap img { display: block; width: 100%; height: auto; }
  .bottom-chips { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: #A1A1AA; }
  .chip { padding: 4px 10px; border-radius: 4px; background: #111114; border: 1px solid #222226; }
  .chip.orange { border-color: rgba(249, 115, 22, 0.55); color: #F97316; }
</style>
</head>
<body>
  <section class="left">
    <div class="top-row">
      <div class="brand">
        <div class="mark">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
            <path d="M3 6.5v11M21 6.5v11M3 6.5h3M3 17.5h3M21 6.5h-3M21 17.5h-3" stroke="#F4F4F5" stroke-width="1.8" stroke-linecap="square"/>
            <path d="M7.5 12h1.5V8.5h2v7h2V9.5h2v5h1.5" stroke="#F97316" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <span class="mono" style="font-size:13px;font-weight:700;color:#A1A1AA">MIT · v0.2.0 PWA</span>
      </div>
      <span class="badge mono">● 100% OFFLINE</span>
    </div>

    <div class="title-block">
      <h1>LoopDeck</h1>
      <div class="zh">扒练台 · Offline Practice Deck</div>
      <p>60fps dance mirror, side-by-side local webcam posture compare, 4-fader stem/EQ mixer, step-up speed trainer, A-B WAV loop export &amp; tempo mastery log.</p>
      <div class="specs">
        <div class="spec-cell">
          <div class="spec-k mono">Mirror + Cam</div>
          <div class="spec-v mono">Flip <span>M</span> · Cam <span>W</span></div>
        </div>
        <div class="spec-cell">
          <div class="spec-k mono">4-Fader Mixer</div>
          <div class="spec-v mono"><span>4-Stem</span> + Mid-Side DSP</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k mono">A-B Loop WAV</div>
          <div class="spec-v mono"><span>Speed</span> + Stems Export</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k mono">Mastery Log</div>
          <div class="spec-v mono">Offline <span>PWA</span> + CLI</div>
        </div>
      </div>
    </div>

    <div class="footer mono">
      <strong>github.com/xixihhhh/loopdeck</strong>
      <span>EN / 简体中文</span>
    </div>
  </section>

  <section class="right">
    <div class="frame-bar mono">
      <div class="dots"><span class="dot o"></span><span class="dot g"></span><span class="dot"></span></div>
      <span>OFFLINE INSTALLABLE PWA · ZERO SERVER UPLOAD</span>
    </div>
    <div class="shot-wrap">
      <img src="${obsidianDataUri}" alt="LoopDeck Studio" />
    </div>
    <div class="bottom-chips mono">
      <span class="chip orange">A-B Loop + Speed WAV Export</span>
      <span class="chip">Webcam Mirror (W)</span>
      <span class="chip">Mastery Tracker</span>
    </div>
  </section>
</body>
</html>`;
}

async function run() {
  mkdirSync(ASSETS_DIR, { recursive: true });
  const { server, port } = await startStaticServer();
  const tempProfile = mkdtempSync(join(tmpdir(), 'loopdeck-chrome-'));
  const gifFramesDir = mkdtempSync(join(tmpdir(), 'loopdeck-gif-frames-'));
  let chromeProc = null;
  let cdp = null;

  try {
    const launched = await launchChrome(tempProfile);
    chromeProc = launched.proc;
    cdp = await connectCdp(launched.wsUrl);

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    const errors = [];
    cdp.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.method === 'Runtime.exceptionThrown') {
        errors.push(m.params?.exceptionDetails?.text || 'Runtime exception');
      }
    });

    // 0. Render crisp bespoke PWA icons (192x192 & 512x512)
    for (const size of [192, 512]) {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width: size, height: size, deviceScaleFactor: 1, mobile: false },
        sessionId
      );
      await cdp.send('Page.setDocumentContent', { frameId: targetId, html: buildIconHtml(size) }, sessionId);
      await delay(150);
      const iconShot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
      writeFileSync(join(ASSETS_DIR, `icon-${size}.png`), Buffer.from(iconShot.data, 'base64'));
    }

    // 1. Capture Obsidian English 1440x900 Studio
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false },
      sessionId
    );
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?lang=en&theme=obsidian` }, sessionId);
    await delay(1000);

    const metricsEn = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => ({
          docH: document.documentElement.scrollHeight,
          winH: window.innerHeight,
          docW: document.documentElement.scrollWidth,
          winW: window.innerWidth,
          hasCamBtn: Boolean(document.getElementById('btn-webcam')),
          hasLogBtn: Boolean(document.getElementById('btn-practice-log')),
          hasPwaBtn: Boolean(document.getElementById('btn-install-pwa')),
          hasWavBtn: Boolean(document.getElementById('btn-export-ab-wav')),
        }))()`,
        returnByValue: true,
      },
      sessionId
    );
    console.log('LoopDeck v0.2.0 EN layout metrics:', JSON.stringify(metricsEn.result.value));

    const shotObsidian = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    const obsidianBuf = Buffer.from(shotObsidian.data, 'base64');
    const obsidianPath = join(ASSETS_DIR, 'studio-obsidian.png');
    writeFileSync(obsidianPath, obsidianBuf);

    // Interactive check: Webcam Compare split toggle (graceful fallback in headless Chrome) + Mastery Log modal
    const interactiveRes = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          document.getElementById('btn-webcam')?.click();
          const splitOpen = document.getElementById('stage-viewport-wrap')?.classList.contains('is-webcam-split');
          document.getElementById('btn-webcam')?.click();
          const splitClosed = !document.getElementById('stage-viewport-wrap')?.classList.contains('is-webcam-split');
          document.getElementById('btn-practice-log')?.click();
          const logOpen = document.getElementById('modal-practice-log')?.classList.contains('open');
          document.querySelector('#modal-practice-log [data-close-modal]')?.click();
          return { splitOpen, splitClosed, logOpen };
        })()`,
        returnByValue: true,
        userGesture: true,
      },
      sessionId
    );
    console.log('LoopDeck v0.2.0 interactive checks:', JSON.stringify(interactiveRes.result.value));

    // 2. Capture Warm Alabaster 简体中文 1440x900 Studio
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?lang=zh&theme=alabaster` }, sessionId);
    await delay(900);
    await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          document.querySelector('[data-zoom="1.5"]')?.click();
          document.getElementById('btn-solo-drums')?.click();
          document.getElementById('btn-click-toggle')?.click();
          return true;
        })()`,
        returnByValue: true,
      },
      sessionId
    );
    await delay(300);

    const shotAlabaster = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    writeFileSync(join(ASSETS_DIR, 'studio-alabaster-zh.png'), Buffer.from(shotAlabaster.data, 'base64'));

    // 3. Render crisp 1280x640 Social Preview card
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      { width: 1280, height: 640, deviceScaleFactor: 1, mobile: false },
      sessionId
    );
    await cdp.send(
      'Page.setDocumentContent',
      { frameId: targetId, html: buildSocialPreviewHtml(`data:image/png;base64,${shotObsidian.data}`) },
      sessionId
    );
    await delay(400);
    const shotSocial = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    writeFileSync(join(ASSETS_DIR, 'social-preview.png'), Buffer.from(shotSocial.data, 'base64'));

    // 4. REAL Animated Demo GIF Capture (1280x800 -> crisp 2-pass FFmpeg 960x600 < 1.6MB)
    // Flow: mirrored dancer moving -> toggling Mirror ON/OFF -> dragging Vocals fader down -> stepping speed 0.70x -> 0.85x -> 1.00x across A-B loop!
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
      sessionId
    );
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?lang=en&theme=obsidian` }, sessionId);
    await delay(500);
    // Clear persisted localStorage from earlier Alabaster/ZH Solo capture so GIF starts pristine in Full Mix EN
    await cdp.send(
      'Runtime.evaluate',
      { expression: `localStorage.clear(); true`, returnByValue: true },
      sessionId
    );
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?lang=en&theme=obsidian` }, sessionId);
    await delay(900);

    // Disable 4-beat pre-roll count-in for instant motion start, set speed 0.70x, start live playback!
    await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          document.getElementById('btn-countin-toggle')?.click();
          document.querySelector('[data-speed-preset="0.7"]')?.click();
          document.getElementById('btn-play')?.click();
          return document.getElementById('play-label')?.textContent;
        })()`,
        returnByValue: true,
        userGesture: true,
      },
      sessionId
    );
    await delay(250);

    let frameIdx = 0;
    const captureFrames = async (count, stepMs = 110) => {
      for (let i = 0; i < count; i += 1) {
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
        writeFileSync(
          join(gifFramesDir, `frame_${String(++frameIdx).padStart(4, '0')}.png`),
          Buffer.from(shot.data, 'base64')
        );
        await delay(stepMs);
      }
    };

    // Verify dancer/playhead is actively advancing during live playback
    const t0 = await cdp.send(
      'Runtime.evaluate',
      { expression: `document.getElementById('lcd-current')?.textContent`, returnByValue: true },
      sessionId
    );
    // Phase 1: Mirrored dancer moving cleanly at 0.70x across A-B loop (12 frames)
    await captureFrames(12, 105);
    const t1 = await cdp.send(
      'Runtime.evaluate',
      { expression: `document.getElementById('lcd-current')?.textContent`, returnByValue: true },
      sessionId
    );
    console.log('LoopDeck live playhead progression:', t0.result.value, '->', t1.result.value);

    // Phase 2: Toggle Mirror OFF -> ON visibly while dancing (14 frames)
    await cdp.send(
      'Runtime.evaluate',
      { expression: `document.getElementById('btn-mirror')?.click()`, userGesture: true },
      sessionId
    );
    await captureFrames(7, 105);
    await cdp.send(
      'Runtime.evaluate',
      { expression: `document.getElementById('btn-mirror')?.click()`, userGesture: true },
      sessionId
    );
    await captureFrames(7, 105);

    // Phase 3: Smoothly drag Vocals vertical hardware fader down to mute (10 frames)
    const faderRect = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          const r = document.querySelector('[data-fader="vocals"]')?.getBoundingClientRect();
          return r ? { x: r.left + r.width / 2, top: r.top, height: r.height } : null;
        })()`,
        returnByValue: true,
      },
      sessionId
    );
    const fr = faderRect.result.value;
    if (fr) {
      const startY = fr.top + fr.height * 0.34;
      const endY = fr.top + fr.height * 0.96;
      await cdp.send(
        'Input.dispatchMouseEvent',
        { type: 'mousePressed', x: fr.x, y: startY, button: 'left', clickCount: 1 },
        sessionId
      );
      for (let s = 1; s <= 7; s += 1) {
        const y = startY + ((endY - startY) * s) / 7;
        await cdp.send(
          'Input.dispatchMouseEvent',
          { type: 'mouseMoved', x: fr.x, y, button: 'left', buttons: 1 },
          sessionId
        );
        await captureFrames(1, 95);
      }
      await cdp.send(
        'Input.dispatchMouseEvent',
        { type: 'mouseReleased', x: fr.x, y: endY, button: 'left', clickCount: 1 },
        sessionId
      );
      await captureFrames(3, 100);
    }

    // Phase 4: Step speed 0.70x -> 0.85x -> 1.00x across the A-B loop! (18 frames)
    await cdp.send(
      'Runtime.evaluate',
      { expression: `document.querySelector('[data-speed-preset="0.85"]')?.click()`, userGesture: true },
      sessionId
    );
    await captureFrames(9, 105);

    await cdp.send(
      'Runtime.evaluate',
      { expression: `document.querySelector('[data-speed-preset="1"]')?.click()`, userGesture: true },
      sessionId
    );
    await captureFrames(10, 105);

    // 2-Pass FFmpeg palettegen / paletteuse encoding (< 1.6 MB)
    const palettePath = join(gifFramesDir, 'palette.png');
    const demoGifPath = join(ASSETS_DIR, 'demo.gif');
    const inputPattern = join(gifFramesDir, 'frame_%04d.png');

    execFileSync(
      FFMPEG,
      [
        '-y',
        '-framerate',
        '10',
        '-i',
        inputPattern,
        '-vf',
        'scale=960:-1:flags=lanczos,palettegen=max_colors=128:stats_mode=diff',
        palettePath,
      ],
      { stdio: 'pipe' }
    );
    execFileSync(
      FFMPEG,
      [
        '-y',
        '-framerate',
        '10',
        '-i',
        inputPattern,
        '-i',
        palettePath,
        '-lavfi',
        'scale=960:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
        '-loop',
        '0',
        demoGifPath,
      ],
      { stdio: 'pipe' }
    );

    const gifSizeKb = (statSync(demoGifPath).size / 1024).toFixed(1);
    if (errors.length > 0) {
      throw new Error(`Console/runtime errors detected: ${errors.join('; ')}`);
    }

    console.log('LoopDeck v0.2.0 visuals & demo GIF captured cleanly:');
    console.log(' - icon-192.png & icon-512.png');
    console.log(' -', obsidianPath);
    console.log(' -', join(ASSETS_DIR, 'studio-alabaster-zh.png'));
    console.log(' -', join(ASSETS_DIR, 'social-preview.png'));
    console.log(` - ${demoGifPath} (${gifSizeKb} KB, ${frameIdx} frames)`);
  } finally {
    if (cdp) {
      try {
        await cdp.send('Browser.close').catch(() => {});
        cdp.close();
      } catch {
        // ignore
      }
    }
    if (chromeProc && !chromeProc.killed) {
      chromeProc.kill('SIGTERM');
      await new Promise((res) => {
        chromeProc.once('exit', res);
        setTimeout(res, 1500);
      });
    }
    server.close();
    try {
      rmSync(tempProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
      rmSync(gifFramesDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
    } catch {
      // ignore lingering OS cache locks
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
