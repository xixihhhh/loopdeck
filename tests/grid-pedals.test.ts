import { describe, expect, it } from 'vitest';
import {
  generateBeatGrid, getBeatPosition, createDefaultMetronomeConfig,
  nudgeDownbeat, nextBarTime, snapToBeat,
} from '../src/engine/metronome.js';
import { getWaveformViewWindow, canvasXToTime, timeToCanvasX } from '../src/ui/waveform-canvas.js';
import { parseSessionJson } from '../src/engine/sections.js';
import {
  bindPedal, decodePedalMessage, defaultBindings, mappedAction,
  pedalKey, pressedPedal, readBindings,
} from '../src/engine/pedals.js';

describe('Waveform beat grid in source seconds', () => {
  it('extends the 8-count either side of the chosen downbeat, including negative nudges', () => {
    const ticks = generateBeatGrid(5, 120, 1, 8);
    expect(ticks.map(t => t.beat)).toEqual([7, 8, 1, 2, 3, 4, 5, 6, 7, 8, 1]);
    expect(ticks.filter(t => t.isDownbeat).map(t => [t.bar, t.timeSec])).toEqual([[1, 1], [2, 5]]);
    const beforeZero = nudgeDownbeat(0, -1);
    expect(beforeZero).toBe(-0.01);
    expect(nudgeDownbeat(beforeZero, 1)).toBe(0);
    expect(generateBeatGrid(2, 120, beforeZero, 4)[0].timeSec).toBeCloseTo(0.49);
    expect(getBeatPosition(0.49, 120, beforeZero, 4).beat).toBe(2);
  });

  it.each([1, 2, 4, 8])('keeps submillisecond alignment for fractional BPM at %d× zoom', zoom => {
    const view = getWaveformViewWindow(128, zoom, 29.7);
    const ticks = generateBeatGrid(128, 137.3, 1.019, 8, view.viewStartSec, view.viewStartSec + view.viewDurationSec);
    for (const tick of ticks) {
      const x = timeToCanvasX(tick.timeSec, 1420, view);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1420);
      const time = canvasXToTime(x, 1420, view, 128);
      const pos = getBeatPosition(time, 137.3, 1.019, 8);
      expect([pos.beat, pos.bar]).toEqual([tick.beat, tick.bar]);
      expect(snapToBeat(time + 0.02, 137.3, 1.019, 128)).toBeCloseTo(tick.timeSec, 9);
    }
  });

  it('snaps to the nearest in-bounds beat, with a minimum distance to the other handle', () => {
    expect(snapToBeat(0.349, 120, 0.1, 10)).toBeCloseTo(0.1);
    expect(snapToBeat(0.351, 120, 0.1, 10)).toBeCloseTo(0.6);
    expect(snapToBeat(3.9, 120, 0.1, 4, 0, 2.35)).toBeCloseTo(2.1);
    expect(snapToBeat(0.2, 120, 0.1, 4, 1.25)).toBeCloseTo(1.6);
    expect(snapToBeat(3.99, 120, 0.1, 4)).toBeCloseTo(3.6);
  });

  it('advances to the next bar or track end and preserves settings in session JSON', () => {
    const config = { ...createDefaultMetronomeConfig(120), beatsPerBar: 8, offsetSec: 0.1 };
    expect(nextBarTime(0.1, config, 9)).toBeCloseTo(4.1);
    expect(nextBarTime(8.1, config, 9)).toBe(9);
    const parsed = parseSessionJson(JSON.stringify({ version: 1, title: 'test', durationSec: 12, sections: [],
      offsetSec: -0.01, beatGrid: 8, snapBeats: true }));
    expect(parsed.ok && parsed.session).toMatchObject({ offsetSec: -0.01, beatGrid: 8, snapBeats: true });
  });

  it('generates markers at the end of long recordings without a 20,000 beat cutoff', () => {
    expect(generateBeatGrid(10000, 240, 0, 4, 9999, 10000).map(b => b.timeSec))
      .toEqual([9999, 9999.25, 9999.5, 9999.75, 10000]);
  });
});

describe('Hands-free keyboard and Web MIDI mapping', () => {
  it('learns Note-On and CC separately and ignores releases, invalid and system events', () => {
    expect(decodePedalMessage([0x91, 61, 80])).toEqual({ id: 'Note 2:61', down: true });
    expect(decodePedalMessage([0xbf, 61, 127])).toEqual({ id: 'CC 16:61', down: true });
    expect(decodePedalMessage([0x80, 61, 12])?.down).toBe(false);
    expect(decodePedalMessage([0x90, 61, 0])?.down).toBe(false);
    for (const data of [[0xf8], [0xe1, 0, 1], [0x90, 2], [0x90, 127, 128], [0xb0, -1, 1]]) {
      expect(decodePedalMessage(data)).toBeNull();
    }
    const held = new Set<string>();
    expect([127, 126, 0, 127].map(v => pressedPedal(held, [0xb0, 64, v]))).toEqual(['CC 1:64', null, null, 'CC 1:64']);
  });

  it('rebinds a pedal without double dispatch and keeps both inputs across reload', () => {
    const bindings = defaultBindings();
    bindPedal(bindings, 'restart', 'key', 'PageDown');
    bindPedal(bindings, 'slower', 'midi', 'Note 1:60');
    bindPedal(bindings, 'restart', 'midi', 'Note 1:60');
    const saved = readBindings(JSON.stringify(bindings));
    expect(saved).toEqual(bindings);
    expect(mappedAction(saved, 'key', 'PageDown')).toBe('restart');
    expect(mappedAction(saved, 'key', 'KeyR')).toBeUndefined();
    expect(mappedAction(saved, 'midi', 'Note 1:60')).toBe('restart');
    expect(saved.next.key).toBeUndefined();
    expect(saved.slower.midi).toBeUndefined();
    for (const raw of ['{', '{}', null]) expect(readBindings(raw)).toEqual(defaultBindings());
  });

  it('leaves typing, shortcuts, held keys and IME composition alone', () => {
    const press = { key: 'PageUp', code: 'PageUp' };
    expect(pedalKey(press, null)).toBe('PageUp');
    expect(pedalKey({ code: '', key: 'ArrowRight' }, null)).toBe('ArrowRight');
    for (const tagName of ['INPUT', 'SELECT', 'TEXTAREA']) expect(pedalKey(press, { tagName })).toBeNull();
    expect(pedalKey(press, { isContentEditable: true })).toBeNull();
    for (const flag of ['isComposing', 'repeat', 'altKey', 'metaKey', 'ctrlKey']) {
      expect(pedalKey({ ...press, [flag]: true }, null)).toBeNull();
    }
  });
});
