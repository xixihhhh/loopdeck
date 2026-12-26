export const BPM_DETECT_MIN = 60;
export const BPM_DETECT_MAX = 190;

export interface BpmDetectionOptions {
  /** Minimum BPM search bound (default: 60). */
  minBpm?: number;
  /** Maximum BPM search bound (default: 190). */
  maxBpm?: number;
  /** Maximum audio duration in seconds to analyze (default: 60). */
  maxAnalysisSec?: number;
}

export interface BpmDetectionResult {
  /** Detected primary tempo in [60..190] BPM (rounded to 0.1 BPM). */
  bpm: number;
  /** Periodicity confidence in [0..1] (rounded to 0.01). */
  confidence: number;
  /** Half-time octave candidate (bpm / 2, rounded to 0.1). */
  halfTimeBpm: number;
  /** Double-time octave candidate (bpm * 2, rounded to 0.1). */
  doubleTimeBpm: number;
  /** Estimated first beat phase offset in seconds within [0, 60 / bpm). */
  firstBeatSec: number;
}

export interface AudioBufferLike {
  readonly sampleRate: number;
  getChannelData(channel: number): Float32Array;
}

export interface CountInVisualState {
  active: boolean;
  /** Countdown number shown on stage (e.g. 4 -> 3 -> 2 -> 1), or null when inactive. */
  countdownNumber: number | null;
  /** 1-indexed step in the count-in sequence (1..totalBeats). */
  beatIndex: number;
  totalBeats: number;
  /** Fractional progress within the current beat in [0, 1). */
  beatProgress: number;
  /** Overall count-in progress in [0, 1]. */
  overallProgress: number;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function fallbackResult(minBpm: number, maxBpm: number): BpmDetectionResult {
  const bpm = round1(clamp(120, minBpm, maxBpm));
  return {
    bpm,
    confidence: 0,
    halfTimeBpm: round1(bpm / 2),
    doubleTimeBpm: round1(bpm * 2),
    firstBeatSec: 0,
  };
}

function sampleLinear(arr: Float32Array, idx: number): number {
  if (idx < 0 || idx >= arr.length) return 0;
  const lo = Math.floor(idx);
  const hi = Math.min(arr.length - 1, lo + 1);
  const frac = idx - lo;
  return arr[lo] * (1 - frac) + arr[hi] * frac;
}

function computeNormalizedAcf(signal: Float32Array, maxLag: number): Float32Array {
  const n = signal.length;
  const limit = Math.min(maxLag, n - 1);
  const acf = new Float32Array(limit + 1);

  let energy0 = 0;
  for (let i = 0; i < n; i += 1) {
    energy0 += signal[i] * signal[i];
  }
  const zeroNorm = energy0 / n;
  if (zeroNorm <= 1e-12) return acf;

  acf[0] = 1;
  for (let lag = 1; lag <= limit; lag += 1) {
    let sum = 0;
    const count = n - lag;
    for (let i = 0; i < count; i += 1) {
      sum += signal[i] * signal[i + lag];
    }
    acf[lag] = sum / count / zeroNorm;
  }
  return acf;
}

/**
 * Pure-local automatic BPM estimator using multi-band energy-onset flux
 * + octave-aware comb autocorrelation directly on raw mono PCM samples.
 * Runs identically in browser AudioBuffer RAM and in Node tests/CLI.
 */
export function detectBpmFromPcm(
  samples: Float32Array | ArrayLike<number>,
  sampleRate: number,
  options: BpmDetectionOptions = {}
): BpmDetectionResult {
  const minBpm = clamp(options.minBpm ?? BPM_DETECT_MIN, 40, 220);
  const maxBpm = clamp(options.maxBpm ?? BPM_DETECT_MAX, minBpm + 10, 240);
  const maxAnalysisSec = Math.max(4, options.maxAnalysisSec ?? 60);

  if (!Number.isFinite(sampleRate) || sampleRate < 2000 || samples.length < Math.round(sampleRate * 0.8)) {
    return fallbackResult(minBpm, maxBpm);
  }

  const maxSamples = Math.min(samples.length, Math.round(sampleRate * maxAnalysisSec));
  const hopSize = Math.max(64, Math.round(sampleRate * 0.01)); // ~10ms hop (~100 Hz onset FPS)
  const winSize = hopSize * 2;
  const numFrames = Math.floor((maxSamples - winSize) / hopSize) + 1;
  if (numFrames < 60) {
    return fallbackResult(minBpm, maxBpm);
  }

  const fps = sampleRate / hopSize;

  // 1. Frame energy envelope combining full-band RMS + high-frequency transient difference
  const env = new Float32Array(numFrames);
  let peakAbs = 0;

  for (let f = 0; f < numFrames; f += 1) {
    const start = f * hopSize;
    const end = Math.min(maxSamples, start + winSize);
    const count = Math.max(1, end - start);

    let sumSq = 0;
    let diffSq = 0;
    let prev = samples[start] ?? 0;

    for (let i = start; i < end; i += 1) {
      const s = samples[i] ?? 0;
      const abs = Math.abs(s);
      if (abs > peakAbs) peakAbs = abs;
      sumSq += s * s;
      const d = s - prev;
      diffSq += d * d;
      prev = s;
    }

    const rms = Math.sqrt(sumSq / count);
    const hpRms = Math.sqrt(diffSq / count);
    env[f] = 0.62 * Math.log1p(90 * rms) + 0.38 * Math.log1p(90 * hpRms);
  }

  if (peakAbs < 1e-4) {
    return fallbackResult(minBpm, maxBpm);
  }

  // 2. Half-wave rectified first-order energy onset flux
  const flux = new Float32Array(numFrames);
  for (let f = 1; f < numFrames; f += 1) {
    const diff = env[f] - env[f - 1];
    flux[f] = diff > 0 ? diff : 0;
  }

  // 3. Local adaptive threshold subtraction (O(N) prefix-sum moving mean)
  const prefix = new Float64Array(numFrames + 1);
  for (let f = 0; f < numFrames; f += 1) {
    prefix[f + 1] = prefix[f] + flux[f];
  }

  const radius = Math.max(6, Math.round(0.12 * fps));
  const onsetRaw = new Float32Array(numFrames);
  let onsetMax = 0;

  for (let f = 0; f < numFrames; f += 1) {
    const lo = Math.max(0, f - radius);
    const hi = Math.min(numFrames - 1, f + radius);
    const localMean = (prefix[hi + 1] - prefix[lo]) / (hi - lo + 1);
    const v = flux[f] - 0.85 * localMean;
    if (v > 0) {
      onsetRaw[f] = v;
      if (v > onsetMax) onsetMax = v;
    }
  }

  if (onsetMax <= 1e-7) {
    return fallbackResult(minBpm, maxBpm);
  }

  // Normalize & build lightly smoothed onset envelope for robust fractional-lag correlation
  const onsetSmooth = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f += 1) {
    onsetRaw[f] /= onsetMax;
  }
  for (let f = 0; f < numFrames; f += 1) {
    const left = f > 0 ? onsetRaw[f - 1] : 0;
    const right = f + 1 < numFrames ? onsetRaw[f + 1] : 0;
    onsetSmooth[f] = 0.25 * left + 0.5 * onsetRaw[f] + 0.25 * right;
  }

  // 4. Autocorrelation up to 4× slowest beat lag (for bar-level comb reinforcement)
  const maxBeatLag = (60 * fps) / minBpm;
  const maxAcfLag = Math.min(Math.floor(numFrames * 0.78), Math.ceil(maxBeatLag * 4.1) + 4);
  const acfSmooth = computeNormalizedAcf(onsetSmooth, maxAcfLag);
  const acfRaw = computeNormalizedAcf(onsetRaw, maxAcfLag);

  const scoreCandidate = (candidateBpm: number, acf: Float32Array): { comb: number; weighted: number; base: number } => {
    const lag = (60 * fps) / candidateBpm;
    const a1 = sampleLinear(acf, lag);

    let sum = 0.46 * a1;
    let wSum = 0.46;

    if (lag * 2 <= maxAcfLag) {
      sum += 0.28 * sampleLinear(acf, lag * 2);
      wSum += 0.28;
    }
    if (lag * 3 <= maxAcfLag) {
      sum += 0.14 * sampleLinear(acf, lag * 3);
      wSum += 0.14;
    }
    if (lag * 4 <= maxAcfLag) {
      sum += 0.12 * sampleLinear(acf, lag * 4);
      wSum += 0.12;
    }

    let comb = wSum > 0 ? sum / wSum : 0;

    // Octave disambiguation: if double-time is still inside [minBpm..maxBpm] and half-lag
    // matches nearly as strongly as full-lag, the true fundamental pulse is twice as fast.
    if (candidateBpm * 2 <= maxBpm && a1 > 1e-6) {
      const aHalf = sampleLinear(acf, lag * 0.5);
      if (aHalf > 0.72 * a1) {
        const ratio = Math.min(1, aHalf / a1);
        comb *= 1 - 0.34 * ratio;
      }
    }

    // Gentle human dance/music tempo prior centered around 116 BPM to break close ties
    const octaveDist = Math.log2(candidateBpm / 116);
    const prior = 0.93 + 0.07 * Math.exp(-0.5 * (octaveDist / 0.65) ** 2);

    return { comb, weighted: comb * prior, base: a1 };
  };

  // 5. Coarse grid search across [minBpm..maxBpm] at 0.25 BPM steps
  let bestCoarseBpm = clamp(120, minBpm, maxBpm);
  let bestCoarseWeighted = -1;
  let bestCoarseComb = 0;
  const combSamples: number[] = [];

  for (let bpm = minBpm; bpm <= maxBpm + 1e-6; bpm += 0.25) {
    const res = scoreCandidate(bpm, acfSmooth);
    combSamples.push(res.comb);
    if (res.weighted > bestCoarseWeighted) {
      bestCoarseWeighted = res.weighted;
      bestCoarseComb = res.comb;
      bestCoarseBpm = bpm;
    }
  }

  // 6. Fine refinement around winning peak (±1.0 BPM at 0.05 BPM steps on sharp raw ACF)
  let refinedBpm = bestCoarseBpm;
  let bestFineScore = -1;
  const fineLow = Math.max(minBpm, bestCoarseBpm - 1.0);
  const fineHigh = Math.min(maxBpm, bestCoarseBpm + 1.0);

  for (let bpm = fineLow; bpm <= fineHigh + 1e-6; bpm += 0.05) {
    const sharp = scoreCandidate(bpm, acfRaw).comb;
    const smooth = scoreCandidate(bpm, acfSmooth).comb;
    const combined = 0.6 * sharp + 0.4 * smooth;
    if (combined > bestFineScore) {
      bestFineScore = combined;
      refinedBpm = bpm;
    }
  }

  const finalBpm = round1(clamp(refinedBpm, minBpm, maxBpm));

  // 7. Compute confidence from peak periodicity & prominence above median background
  combSamples.sort((a, b) => a - b);
  const medianComb = combSamples[Math.floor(combSamples.length / 2)] ?? 0;
  const peakLift = bestCoarseComb > 1e-6 ? clamp((bestCoarseComb - medianComb) / bestCoarseComb, 0, 1) : 0;
  const periodicity = clamp(bestCoarseComb / 0.36, 0, 1);
  const noiseGate = bestCoarseComb < 0.05 ? bestCoarseComb / 0.05 : 1;
  const confidence = round2(clamp((0.55 * periodicity + 0.45 * peakLift) * noiseGate, 0, 1));

  // 8. Beat-phase alignment: find firstBeatSec in [0, 60 / finalBpm) maximizing onset alignment
  const beatFrames = (60 * fps) / finalBpm;
  const phaseSteps = Math.max(12, Math.round(beatFrames * 2));
  let bestPhaseFrames = 0;
  let bestPhaseEnergy = -1;

  for (let s = 0; s < phaseSteps; s += 1) {
    const phase = (s / phaseSteps) * beatFrames;
    let energy = 0;
    let count = 0;
    for (let pos = phase; pos < numFrames; pos += beatFrames) {
      energy += sampleLinear(onsetSmooth, pos);
      count += 1;
    }
    const meanEnergy = count > 0 ? energy / count : 0;
    if (meanEnergy > bestPhaseEnergy) {
      bestPhaseEnergy = meanEnergy;
      bestPhaseFrames = phase;
    }
  }

  const beatSec = 60 / finalBpm;
  const rawFirstBeat = bestPhaseFrames / fps;
  const firstBeatSec = round3(rawFirstBeat >= beatSec ? 0 : Math.max(0, rawFirstBeat));

  return {
    bpm: finalBpm,
    confidence,
    halfTimeBpm: round1(finalBpm / 2),
    doubleTimeBpm: round1(finalBpm * 2),
    firstBeatSec,
  };
}

/**
 * Convenience wrapper for Web Audio `AudioBuffer` instances (reads channel 0 directly).
 */
export function detectBpmFromAudioBuffer(
  buffer: AudioBufferLike,
  options: BpmDetectionOptions = {}
): BpmDetectionResult {
  return detectBpmFromPcm(buffer.getChannelData(0), buffer.sampleRate, options);
}

/**
 * Pure frame-accurate visual count-in calculator synced to the audio count-in clock.
 * Returns `active: false` & `countdownNumber: null` seamlessly the instant beat 1 begins.
 */
export function computeCountInVisualState(
  elapsedMs: number,
  beatDurationMs: number,
  totalBeats = 4
): CountInVisualState {
  const safeTotal = Math.max(1, Math.min(8, Math.round(totalBeats)));
  const safeBeatDur = Math.max(100, beatDurationMs);
  const totalDurationMs = safeTotal * safeBeatDur;

  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs >= totalDurationMs) {
    return {
      active: false,
      countdownNumber: null,
      beatIndex: safeTotal,
      totalBeats: safeTotal,
      beatProgress: 0,
      overallProgress: elapsedMs >= totalDurationMs ? 1 : 0,
    };
  }

  const zeroBasedBeat = Math.min(safeTotal - 1, Math.floor(elapsedMs / safeBeatDur));
  const beatProgress = clamp((elapsedMs - zeroBasedBeat * safeBeatDur) / safeBeatDur, 0, 1);
  const countdownNumber = safeTotal - zeroBasedBeat;

  return {
    active: true,
    countdownNumber,
    beatIndex: zeroBasedBeat + 1,
    totalBeats: safeTotal,
    beatProgress,
    overallProgress: clamp(elapsedMs / totalDurationMs, 0, 1),
  };
}
