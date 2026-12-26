import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import {
  copyFileSync,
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
const DOCS_DIR = resolve(process.cwd(), 'docs');
const ASSETS_DIR = join(DOCS_DIR, 'assets');
const BRAIN_SCREENSHOT_PATH =
  '/Users/mikewang/.gemini/antigravity-cli/brain/3154faf1-73f5-475d-b943-40fa723a9bd7/loopdeck-v010-studio.png';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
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
    this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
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

function buildSocialPreviewHtml(obsidianDataUri) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    height: 640px;
    background: #09090B;
    color: #F4F4F5;
    font-family: 'Space Grotesk', 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
    overflow: hidden;
    display: grid;
    grid-template-columns: 492px 1fr;
    border: 1px solid #222226;
  }
  .mono {
    font-family: 'JetBrains Mono', 'SF Mono', ui-monospace, monospace;
    font-variant-numeric: tabular-nums;
  }
  .left {
    padding: 44px 40px 40px 44px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border-right: 1px solid #222226;
    background: #0D0D10;
  }
  .top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .mark {
    width: 40px;
    height: 40px;
    border-radius: 7px;
    background: #141418;
    border: 1px solid #2D2D34;
    display: grid;
    place-items: center;
  }
  .badge {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #22C55E;
    background: rgba(34, 197, 94, 0.12);
    border: 1px solid rgba(34, 197, 94, 0.45);
    padding: 4px 10px;
    border-radius: 4px;
  }
  .title-block h1 {
    font-size: 54px;
    line-height: 1.02;
    letter-spacing: -0.035em;
    font-weight: 700;
    margin-bottom: 8px;
  }
  .title-block .zh {
    font-size: 22px;
    color: #F97316;
    font-weight: 600;
    margin-bottom: 18px;
    letter-spacing: 0.02em;
  }
  .title-block p {
    font-size: 16.5px;
    line-height: 1.48;
    color: #A1A1AA;
  }
  .specs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 22px;
  }
  .spec-cell {
    padding: 10px 12px;
    background: #121216;
    border: 1px solid #222226;
    border-radius: 5px;
  }
  .spec-k {
    font-size: 10px;
    color: #71717A;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-bottom: 4px;
  }
  .spec-v {
    font-size: 13px;
    font-weight: 700;
    color: #F4F4F5;
  }
  .spec-v span { color: #F97316; }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 16px;
    border-top: 1px solid #222226;
    font-size: 12px;
    color: #71717A;
  }
  .footer strong { color: #F4F4F5; }
  .right {
    position: relative;
    background: #09090B;
    padding: 28px 28px 28px 24px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 14px;
  }
  .frame-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    color: #71717A;
  }
  .dots { display: flex; gap: 6px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #27272E; }
  .dot.o { background: #F97316; }
  .dot.g { background: #22C55E; }
  .shot-wrap {
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #2D2D34;
    background: #111114;
    box-shadow: 0 22px 50px rgba(0, 0, 0, 0.72);
  }
  .shot-wrap img {
    display: block;
    width: 100%;
    height: auto;
  }
  .bottom-chips {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11.5px;
    color: #A1A1AA;
  }
  .chip {
    padding: 4px 10px;
    border-radius: 4px;
    background: #111114;
    border: 1px solid #222226;
  }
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
        <span class="mono" style="font-size:13px;font-weight:700;color:#A1A1AA">MIT · v0.1.0</span>
      </div>
      <span class="badge mono">● 100% OFFLINE</span>
    </div>

    <div class="title-block">
      <h1>LoopDeck</h1>
      <div class="zh">扒练台 · Offline Practice Deck</div>
      <p>60fps dance mirror, real-time 4-fader stem &amp; Mid-Side EQ mixer, pitch-preserving step-up speed trainer, and 4-beat count-in A-B deck — zero cloud upload.</p>
      <div class="specs">
        <div class="spec-cell">
          <div class="spec-k mono">Dance Mirror</div>
          <div class="spec-v mono">Flip <span>M</span> · 3.0× Zoom</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k mono">4-Fader Mixer</div>
          <div class="spec-v mono"><span>4-Stem</span> + Mid-Side DSP</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k mono">Tempo Trainer</div>
          <div class="spec-v mono"><span>0.25×–1.5×</span> Step-Up</div>
        </div>
        <div class="spec-cell">
          <div class="spec-k mono">Delivery</div>
          <div class="spec-v mono">Web Studio + <span>npx CLI</span></div>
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
      <span>LIVE OFFLINE STUDIO · ZERO SERVER UPLOAD</span>
    </div>
    <div class="shot-wrap">
      <img src="${obsidianDataUri}" alt="LoopDeck Studio" />
    </div>
    <div class="bottom-chips mono">
      <span class="chip orange">A-B Loop + Colored Sections</span>
      <span class="chip">4-Beat Pre-Roll Click</span>
      <span class="chip">WAV / JSON / MD / CSV Export</span>
    </div>
  </section>
</body>
</html>`;
}

async function run() {
  mkdirSync(ASSETS_DIR, { recursive: true });
  const { server, port } = await startStaticServer();
  const tempProfile = mkdtempSync(join(tmpdir(), 'loopdeck-chrome-'));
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
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    }, sessionId);

    const errors = [];
    cdp.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.method === 'Runtime.exceptionThrown') {
        errors.push(m.params?.exceptionDetails?.text || 'Runtime exception');
      }
    });

    // 1. Capture Obsidian English 1440x900 Studio
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?lang=en&theme=obsidian` }, sessionId);
    await delay(1100);

    // Interactive sanity verification: toggle drums fader boost + check layout bounds
    const metricsEn = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          const docH = document.documentElement.scrollHeight;
          const winH = window.innerHeight;
          const docW = document.documentElement.scrollWidth;
          const winW = window.innerWidth;
          const stage = document.getElementById('stage-canvas');
          const wave = document.getElementById('waveform-canvas');
          const title = document.getElementById('header-track-title')?.textContent;
          const secCount = document.querySelectorAll('.section-card').length;
          return { docH, winH, docW, winW, stageW: stage?.width, stageH: stage?.height, waveW: wave?.width, waveH: wave?.height, title, secCount };
        })()`,
        returnByValue: true,
      },
      sessionId
    );
    console.log('Obsidian EN layout metrics:', JSON.stringify(metricsEn.result.value));

    const shotObsidian = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    const obsidianBuf = Buffer.from(shotObsidian.data, 'base64');
    const obsidianPath = join(ASSETS_DIR, 'studio-obsidian.png');
    writeFileSync(obsidianPath, obsidianBuf);
    copyFileSync(obsidianPath, BRAIN_SCREENSHOT_PATH);

    // Test real interactive controls: click Solo on Vocals, toggle Mirror twice, open Shortcuts modal, close it
    const interactiveRes = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          document.getElementById('btn-solo-vocals')?.click();
          const soloOn = document.getElementById('btn-solo-vocals')?.classList.contains('solo-on');
          const drumsDb = document.getElementById('db-drums')?.textContent;
          document.getElementById('btn-solo-vocals')?.click();
          document.getElementById('btn-mirror')?.click();
          const mirrorAfter1 = document.getElementById('btn-mirror')?.classList.contains('hw-btn-active');
          document.getElementById('btn-mirror')?.click();
          const mirrorAfter2 = document.getElementById('btn-mirror')?.classList.contains('hw-btn-active');
          document.getElementById('btn-shortcuts')?.click();
          const modalOpen = document.getElementById('modal-shortcuts')?.classList.contains('open');
          document.querySelector('#modal-shortcuts [data-close-modal]')?.click();
          return { soloOn, drumsDb, mirrorAfter1, mirrorAfter2, modalOpen };
        })()`,
        returnByValue: true,
      },
      sessionId
    );
    console.log('Interactive verification:', JSON.stringify(interactiveRes.result.value));

    // 2. Capture Warm Alabaster 简体中文 1440x900 Studio (with Solo Drums + 1.5x zoom + Dance Break section selected!)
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
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 640,
      deviceScaleFactor: 1,
      mobile: false,
    }, sessionId);
    const socialHtml = buildSocialPreviewHtml(`data:image/png;base64,${shotObsidian.data}`);
    await cdp.send('Page.setDocumentContent', {
      frameId: targetId,
      html: socialHtml,
    }, sessionId);
    await delay(500);
    const shotSocial = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    writeFileSync(join(ASSETS_DIR, 'social-preview.png'), Buffer.from(shotSocial.data, 'base64'));

    if (errors.length > 0) {
      throw new Error(`Console/runtime errors detected: ${errors.join('; ')}`);
    }

    console.log('Captured screenshots cleanly:');
    console.log(' -', obsidianPath);
    console.log(' -', join(ASSETS_DIR, 'studio-alabaster-zh.png'));
    console.log(' -', join(ASSETS_DIR, 'social-preview.png'));
    console.log(' -', BRAIN_SCREENSHOT_PATH);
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
    } catch {
      // ignore lingering OS cache locks
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
