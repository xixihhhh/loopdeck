import type { BeatPosition, MetronomeConfig } from './types.js';

export const MIN_BPM = 40;
export const MAX_BPM = 240;

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 120;
  return Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, bpm)) * 10) / 10;
}

export function createDefaultMetronomeConfig(bpm = 120): MetronomeConfig {
  return {
    bpm: clampBpm(bpm),
    beatsPerBar: 4,
    offsetSec: 0,
    clickEnabled: false,
    countInEnabled: true,
    countInBeats: 4,
    volume: 0.72,
  };
}

export interface TapTempoResult {
  bpm: number | null;
  intervalsUsed: number;
  confidence: number;
}

/**
 * Calculates BPM from a sequence of tap timestamps (ms).
 * Automatically ignores taps before a gap > maxGapMs (defaults to 2200ms).
 * Trims outliers when 5+ intervals are collected for rock-solid dancer tap-in.
 */
export function computeTapTempo(
  timestampsMs: readonly number[],
  maxGapMs = 2200
): TapTempoResult {
  if (timestampsMs.length < 2) {
    return { bpm: null, intervalsUsed: 0, confidence: 0 };
  }

  // Keep only the contiguous recent tap train
  const recent: number[] = [timestampsMs[timestampsMs.length - 1]];
  for (let i = timestampsMs.length - 2; i >= 0; i -= 1) {
    const gap = recent[0] - timestampsMs[i];
    if (gap <= 0 || gap > maxGapMs) break;
    recent.unshift(timestampsMs[i]);
    if (recent.length >= 12) break;
  }

  if (recent.length < 2) {
    return { bpm: null, intervalsUsed: 0, confidence: 0 };
  }

  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i += 1) {
    const dt = recent[i] - recent[i - 1];
    if (dt >= 180 && dt <= maxGapMs) {
      intervals.push(dt);
    }
  }

  if (intervals.length === 0) {
    return { bpm: null, intervalsUsed: 0, confidence: 0 };
  }

  const sorted = [...intervals].sort((a, b) => a - b);
  const trimmed = sorted.length >= 5 ? sorted.slice(1, -1) : sorted;
  const meanMs = trimmed.reduce((sum, v) => sum + v, 0) / trimmed.length;
  const bpm = clampBpm(60000 / meanMs);

  // Measure stability via coefficient of variation
  const variance =
    trimmed.reduce((sum, v) => sum + (v - meanMs) ** 2, 0) / trimmed.length;
  const cv = Math.sqrt(variance) / meanMs;
  const sampleFactor = Math.min(1, trimmed.length / 4);
  const stability = Math.max(0, Math.min(1, 1 - cv * 4));
  const confidence = Math.round(sampleFactor * stability * 100) / 100;

  return {
    bpm,
    intervalsUsed: trimmed.length,
    confidence,
  };
}

/**
 * Returns 1-indexed bar, 1-indexed beat within bar, and fractional beat progress [0, 1).
 */
export function getBeatPosition(
  timeSec: number,
  bpm: number,
  offsetSec = 0,
  beatsPerBar = 4
): BeatPosition {
  const safeBpm = clampBpm(bpm);
  const safeBeatsPerBar = Math.max(1, Math.round(beatsPerBar));
  const beatDuration = 60 / safeBpm;
  const rawBeats = (timeSec - offsetSec) / beatDuration;
  // Extend the same grid backwards before the chosen downbeat.
  const totalBeat = Math.floor(rawBeats + 1e-9);
  const bar = Math.floor(totalBeat / safeBeatsPerBar) + 1;
  const beat = totalBeat - (bar - 1) * safeBeatsPerBar + 1;
  const beatProgress = Math.max(0, rawBeats - totalBeat);

  return {
    bar,
    beat,
    beatProgress,
    totalBeat,
  };
}

export interface BeatGridMarker {
  timeSec: number;
  bar: number;
  beat: number;
  isDownbeat: boolean;
}

/**
 * Generates beat markers across a track's duration for waveform canvas rendering.
 */
export function generateBeatGrid(
  durationSec: number,
  bpm: number,
  offsetSec = 0,
  beatsPerBar = 4,
  viewStartSec = 0,
  viewEndSec = durationSec
): BeatGridMarker[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [];
  const safeBpm = clampBpm(bpm);
  const safeBeatsPerBar = Math.max(1, Math.round(beatsPerBar));
  const beatDuration = 60 / safeBpm;
  const markers: BeatGridMarker[] = [];

  if (!Number.isFinite(offsetSec)) return [];
  const start = Math.max(0, viewStartSec);
  const end = Math.min(durationSec, viewEndSec);
  const first = Math.ceil((start - offsetSec) / beatDuration - 1e-9);
  const last = Math.floor((end - offsetSec) / beatDuration + 1e-9);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return [];
  // For a very long recording, sample whole bars instead of dropping the tail.
  const stride = last - first > 20000
    ? safeBeatsPerBar * Math.ceil((last - first) / (20000 * safeBeatsPerBar))
    : 1;
  for (let index = Math.ceil(first / stride) * stride; index <= last; index += stride) {
    const t = offsetSec + index * beatDuration;
    const bar = Math.floor(index / safeBeatsPerBar) + 1;
    const beat = index - (bar - 1) * safeBeatsPerBar + 1;
    markers.push({
      timeSec: Math.max(0, Math.min(durationSec, t)),
      bar,
      beat,
      isDownbeat: beat === 1,
    });

  }

  return markers;
}

/** All positions use source seconds. Rate changes affect playback, never grid spacing. */
export function nudgeDownbeat(offsetSec: number, direction: -1 | 1): number {
  return (Math.round(offsetSec * 1000) + direction * 10) / 1000;
}

export function snapToBeat(timeSec: number, bpm: number, offsetSec: number,
  durationSec: number, minSec = 0, maxSec = durationSec): number {
  const step = 60 / clampBpm(bpm);
  const min = Math.max(0, minSec);
  const max = Math.min(durationSec, maxSec);
  const first = Math.ceil((min - offsetSec) / step - 1e-9);
  const last = Math.floor((max - offsetSec) / step + 1e-9);
  const nearest = Math.round((timeSec - offsetSec) / step);
  if (first > last) return Math.max(min, Math.min(max, timeSec));
  return Math.max(min, Math.min(max, offsetSec + Math.max(first, Math.min(last, nearest)) * step));
}

export function nextBarTime(time: number, config: MetronomeConfig, duration: number): number {
  const bar = (60 / clampBpm(config.bpm)) * config.beatsPerBar;
  const index = Math.floor((time - config.offsetSec) / bar + 1e-9) + 1;
  return Math.min(duration, config.offsetSec + index * bar);
}

export interface PreRollCue {
  index: number;
  countdownLabel: number;
  offsetSec: number;
  accent: boolean;
}

/**
 * Builds the 4-beat pre-roll count-in cue schedule (e.g. 4, 3, 2, 1 before loop entry).
 */
export function createPreRollSchedule(
  effectiveBpm: number,
  beats = 4
): { cues: PreRollCue[]; totalDurationSec: number } {
  const safeBpm = clampBpm(effectiveBpm);
  const count = Math.max(1, Math.min(8, Math.round(beats)));
  const beatDur = 60 / safeBpm;
  const cues: PreRollCue[] = [];

  for (let i = 0; i < count; i += 1) {
    cues.push({
      index: i,
      countdownLabel: count - i,
      offsetSec: Math.round(i * beatDur * 1000) / 1000,
      accent: i === 0,
    });
  }

  return {
    cues,
    totalDurationSec: Math.round(count * beatDur * 1000) / 1000,
  };
}

export interface AudioParamLike {
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
}

export interface WoodblockAudioContextLike {
  readonly currentTime: number;
  readonly destination: unknown;
  createOscillator(): {
    type: string;
    frequency: AudioParamLike;
    connect(dest: unknown): unknown;
    start(when?: number): void;
    stop(when?: number): void;
  };
  createGain(): {
    gain: AudioParamLike;
    connect(dest: unknown): unknown;
  };
  createBiquadFilter(): {
    type: string;
    frequency: AudioParamLike;
    Q: AudioParamLike;
    connect(dest: unknown): unknown;
  };
}

/**
 * Synthesizes a tactile studio woodblock / Rim click into a Web Audio context.
 */
export function playWoodblockClick(
  ctx: WoodblockAudioContextLike,
  whenSec: number,
  accent: boolean,
  volume = 0.72
): void {
  const start = Math.max(ctx.currentTime, whenSec);
  const gainLevel = Math.max(0, Math.min(1, volume)) * (accent ? 0.55 : 0.36);

  const osc = ctx.createOscillator();
  const bodyOsc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'triangle';
  bodyOsc.type = 'sine';
  osc.frequency.setValueAtTime(accent ? 1320 : 920, start);
  osc.frequency.exponentialRampToValueAtTime(accent ? 760 : 540, start + 0.032);
  bodyOsc.frequency.setValueAtTime(accent ? 660 : 460, start);

  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(accent ? 1400 : 960, start);
  filter.Q.setValueAtTime(2.6, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainLevel, start + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);

  osc.connect(filter);
  bodyOsc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  bodyOsc.start(start);
  osc.stop(start + 0.065);
  bodyOsc.stop(start + 0.065);
}
