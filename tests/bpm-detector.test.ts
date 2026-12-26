import { describe, expect, it } from 'vitest';
import {
  BPM_DETECT_MAX,
  BPM_DETECT_MIN,
  computeCountInVisualState,
  detectBpmFromAudioBuffer,
  detectBpmFromPcm,
} from '../src/engine/bpm-detector.js';
import { generateProceduralDemoStems } from '../src/engine/demo-track.js';

/**
 * Generates a deterministic synthetic percussive click-track PCM buffer at an exact BPM.
 * Uses sharp exponentially-decayed woodblock/kick impulses so beat onsets are unambiguous.
 */
function createSyntheticClickTrackPcm(
  bpm: number,
  sampleRate = 22050,
  durationSec = 16,
  firstBeatOffsetSec = 0
): Float32Array {
  const totalSamples = Math.round(sampleRate * durationSec);
  const pcm = new Float32Array(totalSamples);
  const beatPeriodSec = 60 / bpm;

  let beatIdx = 0;
  for (let t = firstBeatOffsetSec; t < durationSec - 0.05; t += beatPeriodSec) {
    const startSample = Math.round(t * sampleRate);
    const isDownbeat = beatIdx % 4 === 0;
    const freq = isDownbeat ? 180 : 120;
    const amp = isDownbeat ? 0.95 : 0.78;
    const clickLen = Math.round(sampleRate * 0.045);

    for (let i = 0; i < clickLen && startSample + i < totalSamples; i += 1) {
      const dt = i / sampleRate;
      const env = Math.exp(-dt * 65);
      const tone = Math.sin(2 * Math.PI * (freq + 900 * Math.exp(-dt * 90)) * dt);
      pcm[startSample + i] += amp * env * tone;
    }
    beatIdx += 1;
  }

  return pcm;
}

describe('LoopDeck v0.4.0 Pure-Local Automatic BPM Detector', () => {
  it('detects synthetic 96 BPM click track within ±1.5 BPM with high confidence', () => {
    const sampleRate = 22050;
    const pcm = createSyntheticClickTrackPcm(96, sampleRate, 16, 0.12);
    const res = detectBpmFromPcm(pcm, sampleRate);

    expect(Math.abs(res.bpm - 96)).toBeLessThanOrEqual(1.5);
    expect(res.bpm).toBeGreaterThanOrEqual(BPM_DETECT_MIN);
    expect(res.bpm).toBeLessThanOrEqual(BPM_DETECT_MAX);
    expect(res.confidence).toBeGreaterThanOrEqual(0.7);
    expect(res.halfTimeBpm).toBeCloseTo(res.bpm / 2, 1);
    expect(res.doubleTimeBpm).toBeCloseTo(res.bpm * 2, 1);
    expect(res.firstBeatSec).toBeGreaterThanOrEqual(0);
    expect(res.firstBeatSec).toBeLessThan(60 / res.bpm);
    expect(Math.abs(res.firstBeatSec - 0.12)).toBeLessThanOrEqual(0.05);
  });

  it('detects synthetic 120 BPM click track within ±1.5 BPM and supports AudioBuffer wrapper', () => {
    const sampleRate = 44100;
    const pcm = createSyntheticClickTrackPcm(120, sampleRate, 14, 0.0);
    const fakeAudioBuffer = {
      sampleRate,
      getChannelData: (ch: number) => {
        expect(ch).toBe(0);
        return pcm;
      },
    };

    const res = detectBpmFromAudioBuffer(fakeAudioBuffer);
    expect(Math.abs(res.bpm - 120)).toBeLessThanOrEqual(1.5);
    expect(res.confidence).toBeGreaterThanOrEqual(0.7);
    expect(res.halfTimeBpm).toBeCloseTo(res.bpm / 2, 1);
    expect(res.doubleTimeBpm).toBeCloseTo(res.bpm * 2, 1);
  });

  it('detects synthetic 140 BPM click track within ±1.5 BPM without half-time octave drop', () => {
    const sampleRate = 22050;
    const pcm = createSyntheticClickTrackPcm(140, sampleRate, 16, 0.08);
    const res = detectBpmFromPcm(pcm, sampleRate);

    expect(Math.abs(res.bpm - 140)).toBeLessThanOrEqual(1.5);
    expect(res.confidence).toBeGreaterThanOrEqual(0.7);
    expect(res.halfTimeBpm).toBeCloseTo(res.bpm / 2, 1);
    expect(res.doubleTimeBpm).toBeCloseTo(res.bpm * 2, 1);
  });

  it('accurately estimates built-in procedural 4-stem tracks (urban-120 & pocket-96)', () => {
    const urban = generateProceduralDemoStems('urban-120', 22050);
    const resUrban = detectBpmFromPcm(urban.mixMono, urban.sampleRate);
    expect(Math.abs(resUrban.bpm - 120)).toBeLessThanOrEqual(1.5);
    expect(resUrban.confidence).toBeGreaterThanOrEqual(0.5);

    const pocket = generateProceduralDemoStems('pocket-96', 22050);
    const resPocket = detectBpmFromPcm(pocket.mixMono, pocket.sampleRate);
    expect(Math.abs(resPocket.bpm - 96)).toBeLessThanOrEqual(1.5);
    expect(resPocket.confidence).toBeGreaterThanOrEqual(0.5);
  });

  it('handles silent or ultra-short PCM buffers gracefully with confidence 0', () => {
    const silent = new Float32Array(22050 * 4);
    const resSilent = detectBpmFromPcm(silent, 22050);
    expect(resSilent.confidence).toBe(0);
    expect(resSilent.bpm).toBeGreaterThanOrEqual(BPM_DETECT_MIN);
    expect(resSilent.bpm).toBeLessThanOrEqual(BPM_DETECT_MAX);

    const short = new Float32Array(100);
    const resShort = detectBpmFromPcm(short, 22050);
    expect(resShort.confidence).toBe(0);
    expect(resShort.firstBeatSec).toBe(0);
  });
});

describe('LoopDeck v0.4.0 Full-Stage Visual Count-In Clock Sync', () => {
  it('steps cleanly 4 -> 3 -> 2 -> 1 and disappears seamlessly on beat 1', () => {
    const beatMs = 500; // 120 BPM

    const b4 = computeCountInVisualState(0, beatMs, 4);
    expect(b4.active).toBe(true);
    expect(b4.countdownNumber).toBe(4);
    expect(b4.beatIndex).toBe(1);
    expect(b4.beatProgress).toBeCloseTo(0, 4);

    const b3 = computeCountInVisualState(625, beatMs, 4);
    expect(b3.active).toBe(true);
    expect(b3.countdownNumber).toBe(3);
    expect(b3.beatIndex).toBe(2);
    expect(b3.beatProgress).toBeCloseTo(0.25, 4);

    const b2 = computeCountInVisualState(1250, beatMs, 4);
    expect(b2.active).toBe(true);
    expect(b2.countdownNumber).toBe(2);
    expect(b2.beatIndex).toBe(3);
    expect(b2.beatProgress).toBeCloseTo(0.5, 4);

    const b1 = computeCountInVisualState(1900, beatMs, 4);
    expect(b1.active).toBe(true);
    expect(b1.countdownNumber).toBe(1);
    expect(b1.beatIndex).toBe(4);
    expect(b1.beatProgress).toBeCloseTo(0.8, 4);

    // Beat 1 playback starts at 2000ms -> overlay disappears seamlessly
    const done = computeCountInVisualState(2000, beatMs, 4);
    expect(done.active).toBe(false);
    expect(done.countdownNumber).toBeNull();
    expect(done.overallProgress).toBe(1);
  });
});
