import { describe, expect, it } from 'vitest';
import {
  createSectionBookmark,
  exportCueSheetCsv,
  exportCueSheetMarkdown,
  extractWaveformPeaks,
  findSectionAtTime,
  formatTimecode,
  loadSessionFromStorage,
  parseSessionJson,
  removeSection,
  saveSessionToStorage,
  serializeSessionJson,
  upsertSection,
} from '../src/engine/sections.js';
import {
  applyPanDelta,
  clampVideoTransform,
  createInitialVideoTransform,
  cycleGridMode,
  stepVideoFrame,
} from '../src/engine/video-stage-math.js';
import type { PracticeSession } from '../src/engine/types.js';

function makeSampleSession(): PracticeSession {
  return {
    version: 1,
    trackId: 'test-urban',
    title: 'Urban 120 Practice',
    durationSec: 16,
    bpm: 120,
    offsetSec: 0,
    speed: 0.85,
    semitones: -2,
    preservesPitch: true,
    mirrored: true,
    loop: { enabled: true, pointA: 4, pointB: 12 },
    stepUp: { enabled: true, startSpeed: 0.7, targetSpeed: 1.0, stepSize: 0.05, repeatsPerStep: 2 },
    mixer: {
      mode: 'stems',
      vocalSuppressDepth: 0.85,
      channels: {
        vocals: { level: 0.5, muted: false, solo: false },
        drums: { level: 1.2, muted: false, solo: false },
        bass: { level: 1.0, muted: false, solo: false },
        instruments: { level: 0.9, muted: false, solo: false },
      },
    },
    sections: [
      createSectionBookmark(
        { id: 's1', label: 'Intro', kind: 'intro', startSec: 0, endSec: 4, note: 'Count in' },
        16
      ),
      createSectionBookmark(
        {
          id: 's2',
          label: 'Dance Break',
          kind: 'dance-break',
          startSec: 12,
          endSec: 16,
          note: 'Pivot, lock & freeze',
          targetSpeed: 0.75,
        },
        16
      ),
    ],
    updatedAt: '2026-12-26T12:00:00.000Z',
  };
}

describe('Waveform Peaks, Section Bookmarks & Session Exports', () => {
  it('extracts normalized [0..1] waveform peak buckets from PCM samples', () => {
    const samples = new Float32Array(1000);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = i < 500 ? 0.25 : -0.5;
    }
    const peaks = extractWaveformPeaks(samples, 20);
    expect(peaks.length).toBe(20);
    expect(peaks[0]).toBeCloseTo(0.5, 4);
    expect(peaks[15]).toBeCloseTo(1.0, 4);
  });

  it('sorts, updates, finds, and deletes color-coded section bookmarks cleanly', () => {
    const s2 = createSectionBookmark({ id: 'b', label: 'Chorus', kind: 'chorus', startSec: 8, endSec: 12 }, 16);
    const s1 = createSectionBookmark({ id: 'a', label: 'Intro', kind: 'intro', startSec: 0, endSec: 4 }, 16);
    let list = upsertSection([s2], s1);
    expect(list.map((s) => s.id)).toEqual(['a', 'b']);

    expect(findSectionAtTime(list, 2.0)?.id).toBe('a');
    expect(findSectionAtTime(list, 10.0)?.id).toBe('b');
    expect(findSectionAtTime(list, 6.0)).toBeNull();

    list = removeSection(list, 'a');
    expect(list.map((s) => s.id)).toEqual(['b']);
  });

  it('serializes, validates, and rejects malformed session JSON gracefully', () => {
    const session = makeSampleSession();
    const raw = serializeSessionJson(session);
    const parsed = parseSessionJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.session.title).toBe('Urban 120 Practice');
      expect(parsed.session.semitones).toBe(-2);
      expect(parsed.session.sections.length).toBe(2);
    }

    expect(parseSessionJson('{bad json').ok).toBe(false);
    expect(parseSessionJson(JSON.stringify({ version: 2, title: 'x' })).ok).toBe(false);
    expect(parseSessionJson(JSON.stringify({ version: 1, title: '', durationSec: 10, sections: [] })).ok).toBe(false);
  });

  it('exports Markdown cue sheet and RFC-4180 escaped CSV accurately', () => {
    const session = makeSampleSession();
    const md = exportCueSheetMarkdown(session);
    expect(md).toContain('# LoopDeck Practice Cue Sheet — Urban 120 Practice');
    expect(md).toContain('00:04.00 → 00:12.00');
    expect(md).toContain('| 2 | Dance Break | dance-break |');

    const csv = exportCueSheetCsv(session);
    expect(csv.split('\n').length).toBe(3);
    expect(csv).toContain('"Pivot, lock & freeze"');
    expect(formatTimecode(65.25)).toBe('01:05.25');
  });

  it('persists and restores sessions via storage adapter', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      setItem: (k: string, v: string) => store.set(k, v),
      getItem: (k: string) => store.get(k) ?? null,
    };
    const session = makeSampleSession();
    expect(saveSessionToStorage(session, fakeStorage)).toBe(true);
    const loaded = loadSessionFromStorage('test-urban', fakeStorage);
    expect(loaded?.title).toBe('Urban 120 Practice');
    expect(loaded?.sections.length).toBe(2);
  });
});

describe('Video Stage Mirror, Zoom/Pan Lock & Frame Step Math', () => {
  it('clamps zoom to [1.0, 3.0] and locks pan cleanly at 1.0x', () => {
    const t = createInitialVideoTransform();
    const clampedAt1 = clampVideoTransform({ ...t, zoom: 1.0, panX: 0.4, panY: -0.4 });
    expect(clampedAt1.panX).toBe(0);
    expect(clampedAt1.panY).toBe(0);

    const clampedAt2 = clampVideoTransform({ ...t, zoom: 2.0, panX: 0.9, panY: -0.9 });
    expect(clampedAt2.panX).toBe(0.25);
    expect(clampedAt2.panY).toBe(-0.25);
  });

  it('applies drag pan delta when unlocked and ignores pan when panLocked', () => {
    const unlocked = { ...createInitialVideoTransform(), zoom: 2.0, panLocked: false };
    const moved = applyPanDelta(unlocked, 100, -50, 1000, 500);
    expect(moved.panX).toBeGreaterThan(0);
    expect(moved.panY).toBeLessThan(0);

    const locked = { ...unlocked, panLocked: true };
    expect(applyPanDelta(locked, 100, -50, 1000, 500)).toEqual(locked);
  });

  it('cycles grid overlay modes and steps frames accurately within track duration', () => {
    expect(cycleGridMode('off')).toBe('axis');
    expect(cycleGridMode('axis')).toBe('thirds');
    expect(cycleGridMode('thirds')).toBe('floor');
    expect(cycleGridMode('floor')).toBe('off');

    expect(stepVideoFrame(1.0, 1, 30, 16)).toBeCloseTo(1.0333, 4);
    expect(stepVideoFrame(0.01, -1, 30, 16)).toBe(0);
    expect(stepVideoFrame(15.99, 1, 30, 16)).toBe(16);
  });
});
