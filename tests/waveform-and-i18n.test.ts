import { describe, expect, it } from 'vitest';
import {
  canvasXToTime,
  getWaveformViewWindow,
  timeToCanvasX,
} from '../src/ui/waveform-canvas.js';
import { TRANSLATIONS } from '../src/i18n/translations.js';
import { SECTION_KINDS, SECTION_COLORS } from '../src/engine/sections.js';
import { STEM_IDS } from '../src/engine/types.js';
import { DEMO_TRACKS } from '../src/engine/demo-track.js';

describe('Waveform Coordinate Mapping & Zoom Window', () => {
  it('computes zoomed waveform view window clamped inside track duration', () => {
    const w1 = getWaveformViewWindow(16, 1, 0);
    expect(w1).toEqual({ viewStartSec: 0, viewDurationSec: 16 });

    const w2 = getWaveformViewWindow(16, 2, 5);
    expect(w2).toEqual({ viewStartSec: 5, viewDurationSec: 8 });

    // Clamps scroll overflow past track end
    const wOver = getWaveformViewWindow(16, 4, 15);
    expect(wOver.viewDurationSec).toBe(4);
    expect(wOver.viewStartSec).toBe(12);
  });

  it('round-trips time <-> canvas X pixel coordinates with sub-millisecond accuracy', () => {
    const view = getWaveformViewWindow(16, 2, 4); // [4, 12]
    const x = timeToCanvasX(8, 1000, view);
    expect(x).toBeCloseTo(500, 6);
    expect(canvasXToTime(500, 1000, view, 16)).toBeCloseTo(8, 6);

    // Clamps out-of-bounds pointer coordinates cleanly
    expect(canvasXToTime(-50, 1000, view, 16)).toBe(4);
    expect(canvasXToTime(1500, 1000, view, 16)).toBe(12);
  });
});

describe('Bilingual EN / 简体中文 Translation Completeness & Demo Integrity', () => {
  it('has identical key coverage and non-empty strings across en and zh locales', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const zhKeys = Object.keys(TRANSLATIONS.zh).sort();
    expect(zhKeys).toEqual(enKeys);

    for (const locale of ['en', 'zh'] as const) {
      const t = TRANSLATIONS[locale];
      expect(t.appName.length).toBeGreaterThan(0);
      expect(t.shortcutsItems.length).toBeGreaterThanOrEqual(10);
      for (const stem of STEM_IDS) {
        expect(t.stems[stem].length).toBeGreaterThan(0);
      }
      for (const kind of SECTION_KINDS) {
        expect(t.sectionKinds[kind].length).toBeGreaterThan(0);
        expect(SECTION_COLORS[kind]).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it('defines valid ordered sections within duration for both built-in demo tracks', () => {
    for (const demo of Object.values(DEMO_TRACKS)) {
      expect(demo.bpm).toBeGreaterThanOrEqual(60);
      expect(demo.defaultLoop.pointA).toBeLessThan(demo.defaultLoop.pointB);
      expect(demo.defaultLoop.pointB).toBeLessThanOrEqual(demo.durationSec);
      for (const locale of ['en', 'zh'] as const) {
        const secs = demo.sections[locale];
        expect(secs.length).toBeGreaterThanOrEqual(4);
        for (const sec of secs) {
          expect(sec.startSec).toBeGreaterThanOrEqual(0);
          expect(sec.endSec).toBeLessThanOrEqual(demo.durationSec);
          expect(sec.endSec).toBeGreaterThan(sec.startSec);
        }
      }
    }
  });
});
