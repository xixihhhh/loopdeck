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
  const rel = Math.max(0, timeSec - offsetSec);
  const rawBeats = rel / beatDuration;
  const totalBeat = Math.floor(rawBeats);
  const bar = Math.floor(totalBeat / safeBeatsPerBar) + 1;
  const beat = (totalBeat % safeBeatsPerBar) + 1;
  const beatProgress = rawBeats - totalBeat;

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
  beatsPerBar = 4
): BeatGridMarker[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [];
  const safeBpm = clampBpm(bpm);
  const safeBeatsPerBar = Math.max(1, Math.round(beatsPerBar));
  const beatDuration = 60 / safeBpm;
  const markers: BeatGridMarker[] = [];

  let index = 0;
  let t = Math.max(0, offsetSec);
  while (t <= durationSec + 1e-6 && index < 20000) {
    const bar = Math.floor(index / safeBeatsPerBar) + 1;
    const beat = (index % safeBeatsPerBar) + 1;
    markers.push({
      timeSec: Math.round(t * 1000) / 1000,
      bar,
      beat,
      isDownbeat: beat === 1,
    });
    index += 1;
    t = Math.max(0, offsetSec) + index * beatDuration;
  }

  return markers;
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
