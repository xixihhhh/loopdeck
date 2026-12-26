import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateProceduralDemoStems } from '../src/engine/demo-track.js';
import {
  renderTrimmedLoopWav,
  resampleAudioLinear,
  timeStretchOla,
} from '../src/engine/loop-exporter.js';
import {
  PRACTICE_LOG_STORAGE_KEY,
  createEmptyPracticeLog,
  exportPracticeLogCsv,
  formatPracticeDuration,
  getTrackMasterySummary,
  loadPracticeLog,
  recordPracticeLoop,
  recordPracticeSeconds,
  resetPracticeLog,
  savePracticeLog,
  type StorageLike,
} from '../src/engine/practice-log.js';
import {
  computeSplitStageLayout,
  createInitialWebcamState,
  resolveWebcamErrorStatus,
} from '../src/engine/webcam-compare.js';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('LoopDeck v0.2.0 — Local Side-by-Side Webcam Mirror Compare', () => {
  it('initializes mirrored webcam state off and computes accurate side-by-side split layout', () => {
    const state = createInitialWebcamState();
    expect(state).toEqual({
      enabled: false,
      status: 'off',
      mirrored: true,
      errorCode: null,
    });

    expect(computeSplitStageLayout(1000, false)).toEqual({
      isSplit: false,
      choreoWidth: 1000,
      webcamWidth: 0,
    });

    const split = computeSplitStageLayout(1001, true);
    expect(split.isSplit).toBe(true);
    expect(split.choreoWidth).toBe(500);
    expect(split.webcamWidth).toBe(500);
  });

  it('normalizes permission denied, missing camera, and unknown errors gracefully', () => {
    expect(resolveWebcamErrorStatus({ name: 'NotAllowedError' })).toEqual({
      status: 'denied',
      code: 'NotAllowedError',
    });
    expect(resolveWebcamErrorStatus({ name: 'NotFoundError' })).toEqual({
      status: 'unavailable',
      code: 'NotFoundError',
    });
    expect(resolveWebcamErrorStatus({ name: 'NotReadableError' })).toEqual({
      status: 'unavailable',
      code: 'NotReadableError',
    });
    expect(resolveWebcamErrorStatus(new Error('misc'))).toEqual({
      status: 'error',
      code: 'Error',
    });
  });
});

describe('LoopDeck v0.2.0 — Export Trimmed A-B Practice Loop WAV (Stems + Speed)', () => {
  const demo = generateProceduralDemoStems('urban-120', 22050);

  it('resamples and OLA time-stretches audio inversely proportional to speed', () => {
    const sr = 22050;
    const len = sr; // 1.0s sine wave
    const sine = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      sine[i] = Math.sin((2 * Math.PI * 440 * i) / sr);
    }

    const slowLinear = resampleAudioLinear(sine, 0.5);
    expect(slowLinear.length).toBeCloseTo(len * 2, -2);

    const slowOla = timeStretchOla(sine, 0.75, sr);
    expect(slowOla.length / sr).toBeCloseTo(1 / 0.75, 1);

    const fastOla = timeStretchOla(sine, 1.25, sr);
    expect(fastOla.length / sr).toBeCloseTo(1 / 1.25, 1);
  });

  it('renders trimmed A-B section with custom 4-fader stem mix and speed into valid 16-bit PCM WAV', () => {
    const rendered = renderTrimmedLoopWav({
      trackId: 'demo-urban-120',
      sampleRate: demo.sampleRate,
      startSec: 4,
      endSec: 8, // 4.0s A-B window
      speed: 0.8, // -> 5.0s rendered audio
      preservesPitch: true,
      masterVolume: 0.95,
      stems: demo.stems,
      effectiveGains: { vocals: 0, drums: 1.2, bass: 1.0, instruments: 0.7 },
    });

    // Verify RIFF/WAVE header bytes & exact speed-scaled duration (~5.0s)
    const header = new TextDecoder().decode(rendered.wavBytes.slice(0, 4));
    const wave = new TextDecoder().decode(rendered.wavBytes.slice(8, 12));
    expect(header).toBe('RIFF');
    expect(wave).toBe('WAVE');
    expect(rendered.durationSec).toBeCloseTo(5.0, 1);
    expect(rendered.wavBytes.byteLength).toBe(44 + rendered.frameCount * 4);
    expect(rendered.suggestedFileName).toBe('demo-urban-120-ab-4.0s-8.0s-0.80x.wav');
  });

  it('supports stereo source buffer export (single-file DSP track) with loop repeats', () => {
    const sr = 22050;
    const buf = new Float32Array(sr * 4);
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = Math.sin((2 * Math.PI * 220 * i) / sr) * 0.5;
    }

    const res = renderTrimmedLoopWav({
      trackId: 'local-choreo',
      sampleRate: sr,
      startSec: 1,
      endSec: 2,
      speed: 1.0,
      preservesPitch: false,
      loopRepeats: 2,
      sourceStereo: { left: buf, right: buf },
    });

    expect(res.durationSec).toBeCloseTo(2.0, 1);
    expect(res.suggestedFileName).toContain('2loops.wav');
  });
});

describe('LoopDeck v0.2.0 — Practice Session Log & Tempo Mastery Tracker', () => {
  it('persists practice minutes, completed loops, and highest mastered speed per track & section', () => {
    const storage = createMemoryStorage();
    let log = createEmptyPracticeLog();

    log = recordPracticeSeconds(log, {
      trackId: 'demo-urban-120',
      trackTitle: 'Urban 120',
      sectionId: 'u120-verse',
      sectionLabel: 'Verse',
      deltaSec: 75,
      speed: 0.75,
      nowIso: '2026-12-26T10:00:00.000Z',
    });

    log = recordPracticeLoop(log, {
      trackId: 'demo-urban-120',
      trackTitle: 'Urban 120',
      sectionId: 'u120-verse',
      sectionLabel: 'Verse',
      speed: 0.85,
      loopDurationSec: 4.7,
      nowIso: '2026-12-26T10:01:00.000Z',
    });

    log = recordPracticeLoop(log, {
      trackId: 'demo-urban-120',
      trackTitle: 'Urban 120',
      sectionId: 'u120-verse',
      sectionLabel: 'Verse',
      speed: 1.0,
      loopDurationSec: 4.0,
      nowIso: '2026-12-26T10:02:00.000Z',
    });

    savePracticeLog(log, storage);
    expect(storage.getItem(PRACTICE_LOG_STORAGE_KEY)).toBeTruthy();

    const reloaded = loadPracticeLog(storage);
    const summary = getTrackMasterySummary(reloaded, 'demo-urban-120');
    expect(summary.totalLoops).toBe(2);
    expect(summary.highestSpeed).toBe(1.0);
    expect(summary.totalPracticeSec).toBe(75);
    expect(summary.sectionsMasteredFullSpeed).toBe(1);

    const csv = exportPracticeLogCsv(reloaded);
    expect(csv).toContain('Timestamp,Track,Section,Speed,Loops,DurationSec');
    expect(csv).toContain('1.00x');

    expect(formatPracticeDuration(75, 'en')).toBe('1m 15s');
    expect(formatPracticeDuration(75, 'zh')).toBe('1 分 15 秒');

    const cleared = resetPracticeLog(storage);
    expect(cleared.totalLoops).toBe(0);
    expect(loadPracticeLog(storage).totalLoops).toBe(0);
  });
});

describe('LoopDeck v0.2.0 — PWA & SEO Discovery Kit Integrity', () => {
  const docsDir = join(process.cwd(), 'docs');

  it('ships valid manifest.webmanifest, sw.js, robots.txt, sitemap.xml, and llms.txt', () => {
    for (const file of ['manifest.webmanifest', 'sw.js', 'robots.txt', 'sitemap.xml', 'llms.txt']) {
      expect(existsSync(join(docsDir, file))).toBe(true);
    }

    const manifest = JSON.parse(readFileSync(join(docsDir, 'manifest.webmanifest'), 'utf8'));
    expect(manifest.short_name).toBe('LoopDeck');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i: { sizes: string }) => i.sizes === '192x192')).toBe(true);
    expect(manifest.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true);

    const sw = readFileSync(join(docsDir, 'sw.js'), 'utf8');
    expect(sw).toContain('caches.open');
    expect(sw).toContain('manifest.webmanifest');

    const llms = readFileSync(join(docsDir, 'llms.txt'), 'utf8');
    expect(llms).toContain('https://xixihhhh.github.io/loopdeck/');
    expect(llms).toContain('Webcam');
  });
});
