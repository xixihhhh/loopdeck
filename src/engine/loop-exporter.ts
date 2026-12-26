import { encodeWavPcm16, mixStemsToStereo } from './demo-track.js';
import { clampSpeed } from './trainer.js';
import type { StemId } from './types.js';

export interface RenderTrimmedLoopOptions {
  trackId: string;
  sampleRate: number;
  startSec: number;
  endSec: number;
  speed: number;
  preservesPitch: boolean;
  masterVolume?: number;
  loopRepeats?: number;
  fadeMs?: number;
  stems?: Record<StemId, Float32Array>;
  effectiveGains?: Record<StemId, number>;
  sourceStereo?: { left: Float32Array; right: Float32Array };
}

export interface RenderedLoopWav {
  wavBytes: Uint8Array;
  durationSec: number;
  sampleRate: number;
  frameCount: number;
  suggestedFileName: string;
}

/**
 * Clean linear-interpolation speed resampler (used when Pitch Lock is OFF).
 */
export function resampleAudioLinear(input: Float32Array, speed: number): Float32Array {
  const safeSpeed = clampSpeed(speed);
  if (input.length === 0) return new Float32Array(0);
  if (Math.abs(safeSpeed - 1) < 1e-4) {
    return new Float32Array(input);
  }
  const outLen = Math.max(1, Math.round(input.length / safeSpeed));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const pos = i * safeSpeed;
    const i0 = Math.floor(pos);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

/**
 * Hann-windowed Overlap-Add (WSOLA-lite) time-stretcher that changes tempo
 * while preserving musical pitch cleanly inside local browser RAM or Node.
 */
export function timeStretchOla(
  input: Float32Array,
  speed: number,
  sampleRate: number
): Float32Array {
  const safeSpeed = clampSpeed(speed);
  if (input.length === 0) return new Float32Array(0);
  if (Math.abs(safeSpeed - 1) < 1e-4) {
    return new Float32Array(input);
  }

  // ~46ms Hann window with 50% synthesis overlap
  const winSize = Math.max(256, Math.min(4096, Math.round(sampleRate * 0.046) & ~1));
  if (input.length <= winSize) {
    return resampleAudioLinear(input, safeSpeed);
  }

  const synHop = winSize >> 1;
  const anaHop = Math.max(1, synHop * safeSpeed);
  const outLen = Math.max(winSize, Math.round(input.length / safeSpeed));
  const out = new Float32Array(outLen);
  const norm = new Float32Array(outLen);

  // Precompute Hann window
  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i += 1) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  const maxSearch = Math.min(64, Math.floor(synHop * 0.25));
  let anaPos = 0;
  let prevBestEnd = 0;

  for (let synPos = 0; synPos < outLen; synPos += synHop) {
    const baseAna = Math.min(Math.max(0, Math.round(anaPos)), Math.max(0, input.length - winSize));
    let bestOffset = 0;

    // Small local correlation alignment to minimize phase cancellation at frame joins
    if (synPos > 0 && baseAna > maxSearch && baseAna + winSize + maxSearch < input.length) {
      let bestCorr = Number.NEGATIVE_INFINITY;
      const compareLen = Math.min(96, synHop);
      for (let off = -maxSearch; off <= maxSearch; off += 4) {
        let corr = 0;
        const candStart = baseAna + off;
        for (let k = 0; k < compareLen; k += 2) {
          const prevSample = prevBestEnd + k < input.length ? input[prevBestEnd + k] : 0;
          corr += prevSample * input[candStart + k];
        }
        if (corr > bestCorr) {
          bestCorr = corr;
          bestOffset = off;
        }
      }
    }

    const readStart = Math.max(0, Math.min(input.length - winSize, baseAna + bestOffset));
    prevBestEnd = Math.min(input.length - 1, readStart + synHop);

    for (let i = 0; i < winSize; i += 1) {
      const dst = synPos + i;
      if (dst >= outLen) break;
      const w = hann[i];
      out[dst] += input[readStart + i] * w;
      norm[dst] += w;
    }

    anaPos += anaHop;
  }

  for (let i = 0; i < outLen; i += 1) {
    if (norm[i] > 1e-4) {
      out[i] /= norm[i];
    }
  }
  return out;
}

function applyLoopFadesAndGain(
  samples: Float32Array,
  sampleRate: number,
  gain: number,
  fadeMs: number
): Float32Array {
  const out = new Float32Array(samples.length);
  const fadeSamples = Math.min(
    Math.floor(samples.length / 4),
    Math.max(0, Math.round((fadeMs / 1000) * sampleRate))
  );

  for (let i = 0; i < samples.length; i += 1) {
    let env = 1;
    if (fadeSamples > 0) {
      if (i < fadeSamples) env = i / fadeSamples;
      else if (i >= samples.length - fadeSamples) env = (samples.length - 1 - i) / fadeSamples;
    }
    out[i] = Math.tanh(samples[i] * gain * env);
  }
  return out;
}

function tileRepeats(src: Float32Array, repeats: number): Float32Array {
  const r = Math.max(1, Math.min(8, Math.round(repeats)));
  if (r === 1) return src;
  const out = new Float32Array(src.length * r);
  for (let i = 0; i < r; i += 1) {
    out.set(src, i * src.length);
  }
  return out;
}

/**
 * Renders the exact selected A-B loop section with current 4-fader stem mix,
 * master volume, speed, and Pitch Lock settings into a standard 16-bit PCM WAV file.
 */
export function renderTrimmedLoopWav(opts: RenderTrimmedLoopOptions): RenderedLoopWav {
  const sr = Math.max(8000, Math.round(opts.sampleRate));
  const safeSpeed = clampSpeed(opts.speed);
  const masterVol = Math.max(0, Math.min(1.5, opts.masterVolume ?? 1.0));
  const repeats = Math.max(1, Math.min(8, Math.round(opts.loopRepeats ?? 1)));
  const fadeMs = opts.fadeMs ?? 12;

  const startSample = Math.max(0, Math.floor(opts.startSec * sr));
  const endSample = Math.max(startSample + 1, Math.floor(opts.endSec * sr));

  let rawL: Float32Array;
  let rawR: Float32Array;

  if (opts.stems && opts.effectiveGains) {
    const mixed = mixStemsToStereo(opts.stems, opts.effectiveGains, startSample, endSample);
    rawL = mixed.left;
    rawR = mixed.right;
  } else if (opts.sourceStereo) {
    const sL = opts.sourceStereo.left;
    const sR = opts.sourceStereo.right;
    const clampedStart = Math.max(0, Math.min(sL.length, startSample));
    const clampedEnd = Math.max(clampedStart, Math.min(sL.length, endSample));
    rawL = sL.slice(clampedStart, clampedEnd);
    rawR = sR.slice(clampedStart, Math.min(sR.length, clampedEnd));
  } else {
    throw new Error('No audio stems or decoded stereo buffer provided for WAV loop export');
  }

  const procL = opts.preservesPitch
    ? timeStretchOla(rawL, safeSpeed, sr)
    : resampleAudioLinear(rawL, safeSpeed);
  const procR = opts.preservesPitch
    ? timeStretchOla(rawR, safeSpeed, sr)
    : resampleAudioLinear(rawR, safeSpeed);

  const shapedL = tileRepeats(applyLoopFadesAndGain(procL, sr, masterVol, fadeMs), repeats);
  const shapedR = tileRepeats(applyLoopFadesAndGain(procR, sr, masterVol, fadeMs), repeats);

  const wavBytes = encodeWavPcm16(shapedL, shapedR, sr);
  const safeTrack = opts.trackId.replace(/[^a-zA-Z0-9_-]/g, '-');
  const aTag = `${Math.max(0, opts.startSec).toFixed(1)}s`;
  const bTag = `${Math.max(opts.startSec, opts.endSec).toFixed(1)}s`;
  const speedTag = `${safeSpeed.toFixed(2)}x`;
  const repTag = repeats > 1 ? `-${repeats}loops` : '';

  return {
    wavBytes,
    durationSec: Number((shapedL.length / sr).toFixed(3)),
    sampleRate: sr,
    frameCount: shapedL.length,
    suggestedFileName: `${safeTrack}-ab-${aTag}-${bTag}-${speedTag}${repTag}.wav`,
  };
}
