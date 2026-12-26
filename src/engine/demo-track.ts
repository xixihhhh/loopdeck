import type { Locale, SectionBookmark, StemId } from './types.js';
import { STEM_IDS } from './types.js';

export type DemoTrackId = 'urban-120' | 'pocket-96';

export interface DemoTrackMetadata {
  id: DemoTrackId;
  title: Record<Locale, string>;
  subtitle: Record<Locale, string>;
  bpm: number;
  durationSec: number;
  defaultLoop: { pointA: number; pointB: number };
  sections: Record<Locale, SectionBookmark[]>;
}

export interface GeneratedDemoStems {
  sampleRate: number;
  durationSec: number;
  bpm: number;
  stems: Record<StemId, Float32Array>;
  mixMono: Float32Array;
}

export const DEMO_TRACKS: Record<DemoTrackId, DemoTrackMetadata> = {
  'urban-120': {
    id: 'urban-120',
    title: {
      en: 'Urban 120 — 4-Stem Dance Break',
      zh: 'Urban 120 — 四轨街舞编舞演示',
    },
    subtitle: {
      en: 'Built-in 120 BPM 4-Stem Synth Groove · Ready Offline',
      zh: '内置 120 BPM 四轨合成律动 · 零上传离线可用',
    },
    bpm: 120,
    durationSec: 16,
    defaultLoop: { pointA: 4, pointB: 12 },
    sections: {
      en: [
        {
          id: 'u120-intro',
          label: 'Intro',
          kind: 'intro',
          startSec: 0,
          endSec: 4,
          note: '4-count bounce · find center axis',
          targetSpeed: 1.0,
        },
        {
          id: 'u120-verse',
          label: 'Verse',
          kind: 'verse',
          startSec: 4,
          endSec: 8,
          note: 'Step Left 1-2 · Cross Right 3-4',
          targetSpeed: 0.85,
        },
        {
          id: 'u120-pre',
          label: 'Pre-Chorus',
          kind: 'pre-chorus',
          startSec: 8,
          endSec: 10,
          note: 'Shoulder isolation + chest pop on 4',
          targetSpeed: 0.8,
        },
        {
          id: 'u120-chorus',
          label: 'Chorus',
          kind: 'chorus',
          startSec: 10,
          endSec: 12,
          note: 'Double-time arm lock + pivot turn',
          targetSpeed: 0.75,
        },
        {
          id: 'u120-break',
          label: 'Dance Break',
          kind: 'dance-break',
          startSec: 12,
          endSec: 16,
          note: 'Syncopated footwork + freeze on beat 4',
          targetSpeed: 0.7,
        },
      ],
      zh: [
        {
          id: 'u120-intro',
          label: '前奏 Intro',
          kind: 'intro',
          startSec: 0,
          endSec: 4,
          note: '四拍律动起拍 · 对齐中轴线',
          targetSpeed: 1.0,
        },
        {
          id: 'u120-verse',
          label: '主歌 Verse',
          kind: 'verse',
          startSec: 4,
          endSec: 8,
          note: '1-2 左滑步 · 3-4 右交叉步',
          targetSpeed: 0.85,
        },
        {
          id: 'u120-pre',
          label: '预副歌 Pre-Chorus',
          kind: 'pre-chorus',
          startSec: 8,
          endSec: 10,
          note: '肩部 Isolation + 第 4 拍胸震',
          targetSpeed: 0.8,
        },
        {
          id: 'u120-chorus',
          label: '副歌 Chorus',
          kind: 'chorus',
          startSec: 10,
          endSec: 12,
          note: '双倍速手臂定格 + 轴心转身',
          targetSpeed: 0.75,
        },
        {
          id: 'u120-break',
          label: '舞段 Dance Break',
          kind: 'dance-break',
          startSec: 12,
          endSec: 16,
          note: '切分脚法连击 + 尾拍定格',
          targetSpeed: 0.7,
        },
      ],
    },
  },
  'pocket-96': {
    id: 'pocket-96',
    title: {
      en: 'Pocket 96 — Half-Time Groove',
      zh: 'Pocket 96 — 半拍律动控制',
    },
    subtitle: {
      en: 'Built-in 96 BPM 4-Stem R&B / Popping Pocket',
      zh: '内置 96 BPM 四轨 R&B / Popping 律动轨',
    },
    bpm: 96,
    durationSec: 15,
    defaultLoop: { pointA: 2.5, pointB: 10 },
    sections: {
      en: [
        {
          id: 'p96-intro',
          label: 'Intro',
          kind: 'intro',
          startSec: 0,
          endSec: 2.5,
          note: 'Slow neck glide + wrist roll',
          targetSpeed: 1.0,
        },
        {
          id: 'p96-verse',
          label: 'Verse Groove',
          kind: 'verse',
          startSec: 2.5,
          endSec: 7.5,
          note: 'Hit on beat 3 snare · relaxed knees',
          targetSpeed: 0.9,
        },
        {
          id: 'p96-chorus',
          label: 'Chorus Hook',
          kind: 'chorus',
          startSec: 7.5,
          endSec: 12.5,
          note: 'Body wave left → right · hold beat 4',
          targetSpeed: 0.85,
        },
        {
          id: 'p96-break',
          label: 'Outro Freeze',
          kind: 'dance-break',
          startSec: 12.5,
          endSec: 15,
          note: 'Dimestop + clean ending frame',
          targetSpeed: 0.8,
        },
      ],
      zh: [
        {
          id: 'p96-intro',
          label: '前奏 Intro',
          kind: 'intro',
          startSec: 0,
          endSec: 2.5,
          note: '慢速颈部平移 + 手腕绕环',
          targetSpeed: 1.0,
        },
        {
          id: 'p96-verse',
          label: '主歌律动',
          kind: 'verse',
          startSec: 2.5,
          endSec: 7.5,
          note: '第 3 拍军鼓发力点 · 膝盖松弛',
          targetSpeed: 0.9,
        },
        {
          id: 'p96-chorus',
          label: '副歌 Hook',
          kind: 'chorus',
          startSec: 7.5,
          endSec: 12.5,
          note: '左向右 Wave 传递 · 第 4 拍停顿',
          targetSpeed: 0.85,
        },
        {
          id: 'p96-break',
          label: '尾奏定格',
          kind: 'dance-break',
          startSec: 12.5,
          endSec: 15,
          note: '急停控制 + 干净收尾造型',
          targetSpeed: 0.8,
        },
      ],
    },
  },
};

/** Deterministic pseudo-random generator for reproducible snare/hi-hat transients. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates a real 4-stem musical groove (Drums, Bass, Instruments, Vocal-Formant Cue)
 * at the given sample rate. Deterministic and runs equally in Browser & Node CLI/tests.
 */
export function generateProceduralDemoStems(
  demoId: DemoTrackId = 'urban-120',
  sampleRate = 22050
): GeneratedDemoStems {
  const meta = DEMO_TRACKS[demoId];
  const bpm = meta.bpm;
  const durationSec = meta.durationSec;
  const totalSamples = Math.round(durationSec * sampleRate);
  const beatSec = 60 / bpm;
  const stepSec = beatSec / 4; // 16th-note resolution
  const totalSteps = Math.ceil(durationSec / stepSec);

  const drums = new Float32Array(totalSamples);
  const bass = new Float32Array(totalSamples);
  const instruments = new Float32Array(totalSamples);
  const vocals = new Float32Array(totalSamples);

  const rand = mulberry32(demoId === 'urban-120' ? 20260120 : 20260096);

  // Helpers to render musical transients
  const addKick = (startSample: number, gain: number) => {
    const durSamples = Math.floor(0.22 * sampleRate);
    for (let i = 0; i < durSamples; i += 1) {
      const idx = startSample + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const env = Math.exp(-t * 17);
      const pitch = 46 + 118 * Math.exp(-t * 36);
      const phase = 2 * Math.PI * (46 * t + (118 / 36) * (1 - Math.exp(-t * 36)));
      const click = t < 0.008 ? (1 - t / 0.008) * 0.35 : 0;
      drums[idx] += (Math.sin(phase) * env + click) * gain * 0.65;
      void pitch;
    }
  };

  const addSnare = (startSample: number, gain: number) => {
    const durSamples = Math.floor(0.18 * sampleRate);
    let lp = 0;
    for (let i = 0; i < durSamples; i += 1) {
      const idx = startSample + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const noise = rand() * 2 - 1;
      lp += 0.32 * (noise - lp);
      const hp = noise - lp;
      const envNoise = Math.exp(-t * 24);
      const envBody = Math.exp(-t * 38);
      const body = Math.sin(2 * Math.PI * (195 - 40 * t) * t) * envBody * 0.55;
      drums[idx] += (hp * envNoise * 0.7 + body) * gain * 0.55;
    }
  };

  const addHiHat = (startSample: number, gain: number, open = false) => {
    const durSamples = Math.floor((open ? 0.16 : 0.045) * sampleRate);
    let prev = 0;
    for (let i = 0; i < durSamples; i += 1) {
      const idx = startSample + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const raw = rand() * 2 - 1;
      const hp = raw - prev * 0.85;
      prev = raw;
      const env = Math.exp(-t * (open ? 18 : 62));
      drums[idx] += hp * env * gain * 0.24;
    }
  };

  const addBassNote = (startSample: number, durSec: number, midi: number, gain: number) => {
    const durSamples = Math.floor(durSec * sampleRate);
    const freq = midiToHz(midi);
    for (let i = 0; i < durSamples; i += 1) {
      const idx = startSample + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const attack = Math.min(1, t / 0.008);
      const release = Math.min(1, (durSec - t) / 0.035);
      const decay = 0.55 + 0.45 * Math.exp(-t * 7);
      const env = attack * Math.max(0, release) * decay;
      const fundamental = Math.sin(2 * Math.PI * freq * t);
      const harmonic2 = Math.sin(2 * Math.PI * freq * 2 * t) * 0.32 * Math.exp(-t * 8);
      const harmonic3 = Math.sin(2 * Math.PI * freq * 3 * t) * 0.11 * Math.exp(-t * 14);
      bass[idx] += (fundamental + harmonic2 + harmonic3) * env * gain * 0.48;
    }
  };

  const addChordStab = (
    startSample: number,
    durSec: number,
    notes: readonly number[],
    gain: number
  ) => {
    const durSamples = Math.floor(durSec * sampleRate);
    for (let i = 0; i < durSamples; i += 1) {
      const idx = startSample + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const attack = Math.min(1, t / 0.012);
      const env = attack * Math.exp(-t * 4.5);
      let sum = 0;
      for (const midi of notes) {
        const f = midiToHz(midi);
        sum +=
          Math.sin(2 * Math.PI * f * t) * 0.65 +
          Math.sin(2 * Math.PI * f * 2 * t) * 0.22 * Math.exp(-t * 9) +
          Math.sin(2 * Math.PI * f * 3 * t) * 0.08 * Math.exp(-t * 15);
      }
      instruments[idx] += (sum / notes.length) * env * gain * 0.42;
    }
  };

  /**
   * Formant-rich melodic vocal-style cue synth so soloing/muting `Vocals` is crystal clear.
   */
  const addVocalCue = (
    startSample: number,
    durSec: number,
    midi: number,
    vowelIdx: number,
    gain: number
  ) => {
    const durSamples = Math.floor(durSec * sampleRate);
    const baseFreq = midiToHz(midi);
    // Approximate vowel formants (Ah, Eh, Oh, Ee)
    const formants: readonly [number, number][] = [
      [730, 1090],
      [530, 1840],
      [570, 840],
      [390, 2100],
    ];
    const [f1, f2] = formants[vowelIdx % formants.length];
    for (let i = 0; i < durSamples; i += 1) {
      const idx = startSample + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const attack = Math.min(1, t / 0.025);
      const release = Math.min(1, (durSec - t) / 0.04);
      const env = attack * Math.max(0, release) * (0.78 + 0.22 * Math.sin(2 * Math.PI * 5.2 * t));
      const vibrato = 1 + 0.008 * Math.sin(2 * Math.PI * 5.6 * t);
      const f0 = baseFreq * vibrato;
      // Additive formant-weighted partials
      let sample = 0;
      for (let h = 1; h <= 7; h += 1) {
        const hf = f0 * h;
        const w1 = Math.exp(-Math.pow((hf - f1) / 240, 2));
        const w2 = Math.exp(-Math.pow((hf - f2) / 360, 2));
        const weight = 0.25 / h + w1 * 0.72 + w2 * 0.48;
        sample += Math.sin(2 * Math.PI * hf * t) * weight;
      }
      vocals[idx] += sample * env * gain * 0.22;
    }
  };

  // Musical patterns
  const isUrban = demoId === 'urban-120';
  const kickSteps = isUrban ? [0, 3, 6, 8, 10, 14] : [0, 7, 10];
  const snareSteps = isUrban ? [4, 12] : [8];
  const bassLineA = isUrban
    ? [
        { step: 0, midi: 45, len: 2.5 },
        { step: 3, midi: 45, len: 1.5 },
        { step: 6, midi: 48, len: 2 },
        { step: 8, midi: 50, len: 2 },
        { step: 11, midi: 52, len: 2 },
        { step: 14, midi: 48, len: 1.8 },
      ]
    : [
        { step: 0, midi: 41, len: 4 },
        { step: 6, midi: 44, len: 2 },
        { step: 8, midi: 46, len: 3.5 },
        { step: 12, midi: 48, len: 3 },
      ];

  const chordProg = isUrban
    ? [
        [57, 60, 64, 67], // Am7
        [53, 57, 60, 64], // Fmaj7
        [55, 59, 62, 67], // G6
        [52, 55, 59, 64], // Em7
      ]
    : [
        [53, 56, 60, 63], // Fm7
        [51, 55, 58, 62], // Ebmaj7
        [49, 53, 56, 60], // Dbmaj7
        [48, 52, 55, 58], // C7
      ];

  const vocalPhrase = isUrban
    ? [
        { step: 0, midi: 69, len: 1.6, v: 0 },
        { step: 2, midi: 72, len: 1.6, v: 1 },
        { step: 4, midi: 74, len: 2.2, v: 2 },
        { step: 8, midi: 76, len: 1.6, v: 3 },
        { step: 10, midi: 74, len: 1.6, v: 1 },
        { step: 12, midi: 72, len: 2.8, v: 0 },
      ]
    : [
        { step: 0, midi: 65, len: 2.4, v: 2 },
        { step: 4, midi: 68, len: 2.4, v: 0 },
        { step: 8, midi: 70, len: 2.8, v: 1 },
        { step: 12, midi: 68, len: 2.8, v: 3 },
      ];

  for (let step = 0; step < totalSteps; step += 1) {
    const bar = Math.floor(step / 16);
    const stepInBar = step % 16;
    const samplePos = Math.floor(step * stepSec * sampleRate);
    if (samplePos >= totalSamples) break;

    const isDanceBreak = isUrban ? bar >= 6 : bar >= 5;
    const isIntro = bar < 1;

    // Drums
    if (kickSteps.includes(stepInBar) || (isDanceBreak && stepInBar === 12)) {
      addKick(samplePos, isDanceBreak ? 1.1 : 0.95);
    }
    if (snareSteps.includes(stepInBar) || (bar % 4 === 3 && stepInBar === 15)) {
      addSnare(samplePos, isDanceBreak ? 1.05 : 0.9);
    }
    if (stepInBar % 2 === 0 || (isDanceBreak && stepInBar % 1 === 0)) {
      const open = stepInBar === 14;
      addHiHat(samplePos, stepInBar % 4 === 2 ? 0.95 : 0.6, open);
    }

    // Bass
    for (const note of bassLineA) {
      if (note.step === stepInBar) {
        const transpose = bar % 4 === 1 ? -4 : bar % 4 === 2 ? -2 : 0;
        addBassNote(samplePos, note.len * stepSec, note.midi + transpose, isIntro ? 0.72 : 0.95);
      }
    }

    // Instruments (chord stabs + arpeggio accent in chorus/break)
    const chord = chordProg[bar % chordProg.length];
    if (stepInBar === 0 || stepInBar === 6 || (isDanceBreak && stepInBar === 10)) {
      addChordStab(samplePos, stepSec * (stepInBar === 0 ? 4 : 2.5), chord, isDanceBreak ? 0.95 : 0.8);
    }
    if (!isIntro && stepInBar % 4 === 2) {
      const arpNote = chord[(stepInBar / 2) % chord.length] + 12;
      addChordStab(samplePos, stepSec * 1.4, [arpNote], 0.45);
    }

    // Vocal-formant cue (enters after bar 0 so Intro vs Verse/Chorus feels dynamic)
    if (bar >= 1) {
      for (const cue of vocalPhrase) {
        if (cue.step === stepInBar) {
          const lift = bar >= 5 ? 3 : 0;
          addVocalCue(
            samplePos,
            cue.len * stepSec,
            cue.midi + lift,
            cue.v,
            isDanceBreak ? 0.95 : 0.85
          );
        }
      }
    }
  }

  // Soft limiter + combined mono mix for waveform extraction
  const mixMono = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    drums[i] = Math.tanh(drums[i]);
    bass[i] = Math.tanh(bass[i]);
    instruments[i] = Math.tanh(instruments[i]);
    vocals[i] = Math.tanh(vocals[i]);
    mixMono[i] = Math.tanh((drums[i] + bass[i] + instruments[i] + vocals[i]) * 0.65);
  }

  return {
    sampleRate,
    durationSec,
    bpm,
    stems: { vocals, drums, bass, instruments },
    mixMono,
  };
}

/**
 * Mixes 4 mono stems into a stereo pair (with subtle stereo spread on instruments/vocals)
 * over an optional sample range (perfect for exporting custom A-B loop practice mixdowns!).
 */
export function mixStemsToStereo(
  stems: Record<StemId, Float32Array>,
  effectiveGains: Record<StemId, number>,
  startSample = 0,
  endSample?: number
): { left: Float32Array; right: Float32Array } {
  const maxLen = stems.drums.length;
  const start = Math.max(0, Math.min(maxLen, Math.floor(startSample)));
  const end = Math.max(start, Math.min(maxLen, endSample ?? maxLen));
  const length = end - start;
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  const gV = effectiveGains.vocals ?? 1;
  const gD = effectiveGains.drums ?? 1;
  const gB = effectiveGains.bass ?? 1;
  const gI = effectiveGains.instruments ?? 1;

  for (let i = 0; i < length; i += 1) {
    const idx = start + i;
    const v = (stems.vocals[idx] ?? 0) * gV;
    const d = (stems.drums[idx] ?? 0) * gD;
    const b = (stems.bass[idx] ?? 0) * gB;
    const ins = (stems.instruments[idx] ?? 0) * gI;
    // Slight stereo width on instruments for rich studio feel
    const insDelay = (stems.instruments[Math.max(0, idx - 18)] ?? 0) * gI;

    left[i] = Math.tanh((v + d + b + ins * 0.92 + insDelay * 0.14) * 0.72);
    right[i] = Math.tanh((v + d + b + insDelay * 0.92 + ins * 0.14) * 0.72);
  }

  return { left, right };
}

/**
 * Encodes Float32 PCM buffers into a standard 16-bit PCM RIFF/WAVE binary Uint8Array.
 * Works identically in Browser (Blob download) and Node (fs.writeFileSync).
 */
export function encodeWavPcm16(
  left: Float32Array,
  right: Float32Array | null,
  sampleRate: number
): Uint8Array {
  const numChannels = right ? 2 : 1;
  const frameCount = right ? Math.min(left.length, right.length) : left.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < frameCount; i += 1) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    view.setInt16(offset, sL < 0 ? Math.round(sL * 0x8000) : Math.round(sL * 0x7fff), true);
    offset += 2;
    if (right) {
      const sR = Math.max(-1, Math.min(1, right[i]));
      view.setInt16(offset, sR < 0 ? Math.round(sR * 0x8000) : Math.round(sR * 0x7fff), true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

export function getStemDisplayOrder(): readonly StemId[] {
  return STEM_IDS;
}
