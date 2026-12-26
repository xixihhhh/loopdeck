import { describe, expect, it } from 'vitest';
import {
  clampBpm,
  computeTapTempo,
  createPreRollSchedule,
  generateBeatGrid,
  getBeatPosition,
} from '../src/engine/metronome.js';

describe('BPM Clamping & Tap-Tempo Detector', () => {
  it('clamps BPM to [40, 240] with 0.1 precision', () => {
    expect(clampBpm(20)).toBe(40);
    expect(clampBpm(320)).toBe(240);
    expect(clampBpm(123.46)).toBe(123.5);
    expect(clampBpm(Number.NaN)).toBe(120);
  });

  it('computes exact BPM from steady 120 BPM tap timestamps', () => {
    const taps = [1000, 1500, 2000, 2500, 3000];
    const res = computeTapTempo(taps);
    expect(res.bpm).toBe(120);
    expect(res.intervalsUsed).toBe(4);
    expect(res.confidence).toBeGreaterThan(0.95);
  });

  it('trims outlier taps when 5+ intervals are recorded', () => {
    // 100 BPM = 600ms interval, with one fast glitch (420ms) and one slow glitch (780ms)
    const taps = [0, 600, 1200, 1620, 2220, 3000, 3600];
    const res = computeTapTempo(taps);
    expect(res.bpm).toBe(100);
    expect(res.intervalsUsed).toBe(4);
  });

  it('resets tap train across gaps larger than maxGapMs', () => {
    // Old 80 BPM train (750ms), then 4-second pause, then new 150 BPM train (400ms)
    const taps = [0, 750, 1500, 5500, 5900, 6300, 6700];
    const res = computeTapTempo(taps, 2200);
    expect(res.bpm).toBe(150);
    expect(res.intervalsUsed).toBe(3);
  });

  it('returns null BPM when fewer than 2 taps exist', () => {
    expect(computeTapTempo([]).bpm).toBeNull();
    expect(computeTapTempo([1000]).bpm).toBeNull();
  });
});

describe('Beat Grid & 4-Beat Pre-Roll Count-In', () => {
  it('calculates 1-indexed bar, beat, and fractional beatProgress', () => {
    // At 120 BPM, 1 beat = 0.5s, 1 bar (4/4) = 2.0s
    expect(getBeatPosition(0, 120)).toEqual({
      bar: 1,
      beat: 1,
      beatProgress: 0,
      totalBeat: 0,
    });

    const p = getBeatPosition(2.75, 120);
    expect(p.bar).toBe(2);
    expect(p.beat).toBe(2);
    expect(p.beatProgress).toBeCloseTo(0.5, 5);
    expect(p.totalBeat).toBe(5);
  });

  it('generates beat grid markers with downbeats on beat 1 of each bar', () => {
    const grid = generateBeatGrid(4.0, 120, 0, 4);
    expect(grid.length).toBe(9); // 0.0, 0.5, ..., 4.0
    expect(grid[0]).toEqual({ timeSec: 0, bar: 1, beat: 1, isDownbeat: true });
    expect(grid[1]).toEqual({ timeSec: 0.5, bar: 1, beat: 2, isDownbeat: false });
    expect(grid[4]).toEqual({ timeSec: 2, bar: 2, beat: 1, isDownbeat: true });
  });

  it('creates an accurate 4-beat pre-roll count-in schedule with beat-1 accent', () => {
    const schedule = createPreRollSchedule(120, 4);
    expect(schedule.totalDurationSec).toBe(2.0);
    expect(schedule.cues.map((c) => c.countdownLabel)).toEqual([4, 3, 2, 1]);
    expect(schedule.cues.map((c) => c.offsetSec)).toEqual([0, 0.5, 1.0, 1.5]);
    expect(schedule.cues[0].accent).toBe(true);
    expect(schedule.cues[1].accent).toBe(false);
  });
});
