import { STEM_IDS, type MixerMode, type MixerState, type StemChannelState, type StemId } from './types.js';

export const MAX_CHANNEL_LEVEL = 1.5;
export const MIN_CHANNEL_LEVEL = 0;

export function clampChannelLevel(level: number): number {
  if (!Number.isFinite(level)) return 1.0;
  return Math.round(Math.min(MAX_CHANNEL_LEVEL, Math.max(MIN_CHANNEL_LEVEL, level)) * 100) / 100;
}

export function createInitialMixerState(mode: MixerMode = 'stems'): MixerState {
  const makeChannel = (id: StemId): StemChannelState => ({
    id,
    level: 1.0,
    muted: false,
    solo: false,
  });

  return {
    mode,
    masterVolume: 0.9,
    vocalSuppressDepth: 0.85,
    centerFocus: true,
    channels: {
      vocals: makeChannel('vocals'),
      drums: makeChannel('drums'),
      bass: makeChannel('bass'),
      instruments: makeChannel('instruments'),
    },
  };
}

/**
 * Computes effective linear gain per stem channel following studio console solo/mute rules:
 * - If any channel has `solo: true`, non-soloed channels are silenced (0).
 * - A channel with `muted: true` is always silenced (0), even if solo is also toggled.
 */
export function computeEffectiveChannelGains(
  channels: Record<StemId, Pick<StemChannelState, 'level' | 'muted' | 'solo'>>
): Record<StemId, number> {
  const anySolo = STEM_IDS.some((id) => channels[id].solo);
  const result = {} as Record<StemId, number>;

  for (const id of STEM_IDS) {
    const ch = channels[id];
    if (ch.muted) {
      result[id] = 0;
    } else if (anySolo && !ch.solo) {
      result[id] = 0;
    } else {
      result[id] = clampChannelLevel(ch.level);
    }
  }

  return result;
}

export function linearGainToDb(gain: number): number {
  if (!Number.isFinite(gain) || gain <= 0.0005) return -Infinity;
  return Math.round(20 * Math.log10(gain) * 10) / 10;
}

export function dbToLinearGain(db: number): number {
  if (!Number.isFinite(db) || db <= -72) return 0;
  return Math.pow(10, db / 20);
}

export function formatGainDb(gain: number): string {
  const db = linearGainToDb(gain);
  if (!Number.isFinite(db)) return '-∞ dB';
  if (Math.abs(db) < 0.05) return '0.0 dB';
  return db > 0 ? `+${db.toFixed(1)} dB` : `${db.toFixed(1)} dB`;
}

export interface MidSideMatrixCoeffs {
  /** Gain applied to Mid vocal band (300–3600 Hz center component). */
  vocalMidGain: number;
  /** Gain applied to Side stereo bus (L - R / R - L). */
  sideStereoGain: number;
  /** Phase-cancellation polarity inversion amount applied to center vocal band [0..1]. */
  cancelAmount: number;
  /** Sub-bass Linkwitz-Riley lowpass gain (<160 Hz). */
  bassBandGain: number;
  /** Drum punch transient band gain (160–420 Hz + 2.5–6 kHz). */
  drumPunchGain: number;
  /** Instruments/Air high-shelf & stereo harmonic gain. */
  instrumentsGain: number;
}

/**
 * Translates 4-fader effective gains into real-time Mid-Side + 4-Band Crossover DSP coefficients
 * for single-file zero-wait practice mode (any dropped MP4/WebM/MP3/WAV).
 */
export function computeMidSideDspMatrix(
  effectiveGains: Record<StemId, number>,
  vocalSuppressDepth = 0.85
): MidSideMatrixCoeffs {
  const depth = Math.max(0, Math.min(1, Number.isFinite(vocalSuppressDepth) ? vocalSuppressDepth : 0.85));
  const v = clampChannelLevel(effectiveGains.vocals);
  const d = clampChannelLevel(effectiveGains.drums);
  const b = clampChannelLevel(effectiveGains.bass);
  const ins = clampChannelLevel(effectiveGains.instruments);

  // When vocals fader is pulled below 1.0, phase-cancel center mid vocal band smoothly up to depth
  const cancelAmount = v < 1.0 ? Math.round((1.0 - v) * depth * 1000) / 1000 : 0;

  // When vocals is soloed (others = 0), emphasize center vocal mid extraction cleanly
  const othersSum = d + b + ins;
  const vocalSoloBoost = v > 0 && othersSum === 0 ? 1.2 : 1.0;

  // Side stereo content tracks instruments + slight drum width
  const sideStereoGain = Math.round((ins * 0.82 + d * 0.28) * 1000) / 1000;

  return {
    vocalMidGain: Math.round(v * vocalSoloBoost * 1000) / 1000,
    sideStereoGain,
    cancelAmount,
    bassBandGain: b,
    drumPunchGain: d,
    instrumentsGain: ins,
  };
}

/**
 * Pure Mid-Side stereo frame processor (used in offline tests and validation of L-R vocal suppression).
 * Input: stereo sample pair (left, right) + suppression depth [0..1].
 * Output: center-suppressed stereo pair where identical L=R center energy cancels out as depth -> 1.
 */
export function processMidSideSample(
  left: number,
  right: number,
  midGain: number,
  sideGain: number
): [number, number] {
  const mid = 0.5 * (left + right);
  const side = 0.5 * (left - right);
  const outL = mid * midGain + side * sideGain;
  const outR = mid * midGain - side * sideGain;
  return [outL, outR];
}

export type MixerPresetId = 'full' | 'karaoke' | 'rhythm' | 'acappella' | 'instrumental';

export const MIXER_PRESETS: Record<
  MixerPresetId,
  Record<StemId, { level: number; muted: boolean; solo: boolean }>
> = {
  full: {
    vocals: { level: 1.0, muted: false, solo: false },
    drums: { level: 1.0, muted: false, solo: false },
    bass: { level: 1.0, muted: false, solo: false },
    instruments: { level: 1.0, muted: false, solo: false },
  },
  karaoke: {
    vocals: { level: 0.0, muted: true, solo: false },
    drums: { level: 1.05, muted: false, solo: false },
    bass: { level: 1.0, muted: false, solo: false },
    instruments: { level: 1.05, muted: false, solo: false },
  },
  rhythm: {
    vocals: { level: 0.25, muted: false, solo: false },
    drums: { level: 1.2, muted: false, solo: false },
    bass: { level: 1.15, muted: false, solo: false },
    instruments: { level: 0.0, muted: true, solo: false },
  },
  acappella: {
    vocals: { level: 1.15, muted: false, solo: true },
    drums: { level: 1.0, muted: false, solo: false },
    bass: { level: 1.0, muted: false, solo: false },
    instruments: { level: 1.0, muted: false, solo: false },
  },
  instrumental: {
    vocals: { level: 0.0, muted: true, solo: false },
    drums: { level: 0.75, muted: false, solo: false },
    bass: { level: 0.9, muted: false, solo: false },
    instruments: { level: 1.25, muted: false, solo: false },
  },
};

export function applyMixerPreset(state: MixerState, presetId: MixerPresetId): MixerState {
  const preset = MIXER_PRESETS[presetId];
  return {
    ...state,
    channels: {
      vocals: { ...state.channels.vocals, ...preset.vocals },
      drums: { ...state.channels.drums, ...preset.drums },
      bass: { ...state.channels.bass, ...preset.bass },
      instruments: { ...state.channels.instruments, ...preset.instruments },
    },
  };
}
