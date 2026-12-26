import { describe, expect, it } from 'vitest';
import {
  applyMixerPreset,
  clampChannelLevel,
  computeEffectiveChannelGains,
  computeMidSideDspMatrix,
  createInitialMixerState,
  dbToLinearGain,
  formatGainDb,
  linearGainToDb,
  processMidSideSample,
} from '../src/engine/audio-mixer-math.js';

describe('4-Fader Solo / Mute Gain Matrix', () => {
  it('returns unity levels when no channel is muted or soloed', () => {
    const mixer = createInitialMixerState('stems');
    expect(computeEffectiveChannelGains(mixer.channels)).toEqual({
      vocals: 1,
      drums: 1,
      bass: 1,
      instruments: 1,
    });
  });

  it('silences muted channels cleanly while leaving others untouched', () => {
    const mixer = createInitialMixerState('stems');
    mixer.channels.vocals.muted = true;
    mixer.channels.drums.level = 1.25;
    expect(computeEffectiveChannelGains(mixer.channels)).toEqual({
      vocals: 0,
      drums: 1.25,
      bass: 1,
      instruments: 1,
    });
  });

  it('isolates soloed channel(s) and ensures mute overrides solo', () => {
    const mixer = createInitialMixerState('stems');
    mixer.channels.drums.solo = true;
    mixer.channels.bass.solo = true;
    expect(computeEffectiveChannelGains(mixer.channels)).toEqual({
      vocals: 0,
      drums: 1,
      bass: 1,
      instruments: 0,
    });

    // Mute overrides solo on bass
    mixer.channels.bass.muted = true;
    expect(computeEffectiveChannelGains(mixer.channels)).toEqual({
      vocals: 0,
      drums: 1,
      bass: 0,
      instruments: 0,
    });
  });

  it('applies karaoke, rhythm, and acappella presets cleanly', () => {
    const base = createInitialMixerState('stems');
    const karaoke = applyMixerPreset(base, 'karaoke');
    expect(computeEffectiveChannelGains(karaoke.channels).vocals).toBe(0);
    expect(computeEffectiveChannelGains(karaoke.channels).drums).toBe(1.05);

    const acappella = applyMixerPreset(base, 'acappella');
    const acapGains = computeEffectiveChannelGains(acappella.channels);
    expect(acapGains.vocals).toBe(1.15);
    expect(acapGains.drums).toBe(0);
    expect(acapGains.bass).toBe(0);
    expect(acapGains.instruments).toBe(0);
  });

  it('converts between linear gain and dB with hardware formatting', () => {
    expect(clampChannelLevel(2.5)).toBe(1.5);
    expect(clampChannelLevel(-0.2)).toBe(0);
    expect(linearGainToDb(1.0)).toBe(0);
    expect(linearGainToDb(0)).toBe(-Infinity);
    expect(dbToLinearGain(0)).toBeCloseTo(1, 5);
    expect(dbToLinearGain(-6)).toBeCloseTo(0.5012, 3);
    expect(formatGainDb(1.0)).toBe('0.0 dB');
    expect(formatGainDb(0)).toBe('-∞ dB');
    expect(formatGainDb(1.5)).toBe('+3.5 dB');
  });
});

describe('Mid-Side Vocal Suppressor & 4-Band Crossover DSP Math', () => {
  it('increases center phase-cancellation smoothly as vocals fader drops', () => {
    const full = computeMidSideDspMatrix({ vocals: 1, drums: 1, bass: 1, instruments: 1 }, 0.85);
    expect(full.cancelAmount).toBe(0);

    const muted = computeMidSideDspMatrix({ vocals: 0, drums: 1, bass: 1, instruments: 1 }, 0.85);
    expect(muted.cancelAmount).toBe(0.85);
    expect(muted.vocalMidGain).toBe(0);
    expect(muted.sideStereoGain).toBeGreaterThan(0.9);
  });

  it('boosts center vocal extraction when vocals is soloed', () => {
    const soloVocals = computeMidSideDspMatrix(
      { vocals: 1, drums: 0, bass: 0, instruments: 0 },
      0.85
    );
    expect(soloVocals.vocalMidGain).toBe(1.2);
    expect(soloVocals.sideStereoGain).toBe(0);
  });

  it('cancels center-panned mono signal (L == R) to exact zero under side-only Mid-Side matrix', () => {
    // Center-panned vocal has L = 0.8, R = 0.8
    const [outL, outR] = processMidSideSample(0.8, 0.8, 0, 1);
    expect(outL).toBeCloseTo(0, 8);
    expect(outR).toBeCloseTo(0, 8);

    // Hard-panned stereo instrument (L = 0.6, R = -0.6) survives intact
    const [sideL, sideR] = processMidSideSample(0.6, -0.6, 0, 1);
    expect(sideL).toBeCloseTo(0.6, 8);
    expect(sideR).toBeCloseTo(-0.6, 8);
  });
});
