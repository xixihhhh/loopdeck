import type { PracticeSession, SectionBookmark, SectionKind } from './types.js';
import { clampTime, roundTo } from './trainer.js';

export const SECTION_COLORS: Record<SectionKind, string> = {
  intro: '#64748B',
  verse: '#0EA5E9',
  'pre-chorus': '#D97706',
  chorus: '#F97316',
  'dance-break': '#22C55E',
  bridge: '#EAB308',
};

export const SECTION_KINDS: readonly SectionKind[] = [
  'intro',
  'verse',
  'pre-chorus',
  'chorus',
  'dance-break',
  'bridge',
] as const;

const STORAGE_PREFIX = 'loopdeck.session.v1.';

/**
 * Formats seconds to crisp hardware timecode `MM:SS.cc`.
 */
export function formatTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.00';
  const totalCs = Math.round(sec * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function formatShortTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const totalSec = Math.floor(sec);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Downsamples raw PCM samples into normalized [0, 1] peak buckets for high-DPI canvas rendering.
 */
export function extractWaveformPeaks(
  samples: ArrayLike<number>,
  bucketCount = 320
): Float32Array {
  const count = Math.max(8, Math.min(4096, Math.round(bucketCount)));
  const peaks = new Float32Array(count);
  const len = samples.length;
  if (len === 0) return peaks;

  const samplesPerBucket = len / count;
  let globalMax = 0;

  for (let b = 0; b < count; b += 1) {
    const start = Math.floor(b * samplesPerBucket);
    const end = Math.max(start + 1, Math.min(len, Math.floor((b + 1) * samplesPerBucket)));
    let maxVal = 0;
    const stride = Math.max(1, Math.floor((end - start) / 128));
    for (let i = start; i < end; i += stride) {
      const v = Math.abs(samples[i]);
      if (v > maxVal) maxVal = v;
    }
    peaks[b] = maxVal;
    if (maxVal > globalMax) globalMax = maxVal;
  }

  if (globalMax > 1e-6) {
    for (let b = 0; b < count; b += 1) {
      peaks[b] = Math.min(1, peaks[b] / globalMax);
    }
  }

  return peaks;
}

export function sortSections(sections: readonly SectionBookmark[]): SectionBookmark[] {
  return [...sections].sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
}

export function createSectionBookmark(
  input: {
    id?: string;
    label: string;
    kind: SectionKind;
    startSec: number;
    endSec: number;
    note?: string;
    targetSpeed?: number;
  },
  durationSec: number
): SectionBookmark {
  const safeStart = clampTime(Math.min(input.startSec, input.endSec), durationSec);
  let safeEnd = clampTime(Math.max(input.startSec, input.endSec), durationSec);
  if (safeEnd - safeStart < 0.5 && durationSec >= 0.5) {
    safeEnd = Math.min(durationSec, safeStart + 2.0);
  }
  const cleanLabel = input.label.trim() || input.kind;

  return {
    id: input.id ?? `sec_${Math.random().toString(36).slice(2, 9)}`,
    label: cleanLabel,
    kind: SECTION_KINDS.includes(input.kind) ? input.kind : 'verse',
    startSec: roundTo(safeStart, 2),
    endSec: roundTo(safeEnd, 2),
    note: input.note?.trim() ? input.note.trim() : undefined,
    targetSpeed:
      input.targetSpeed !== undefined && Number.isFinite(input.targetSpeed)
        ? roundTo(input.targetSpeed, 2)
        : undefined,
  };
}

export function upsertSection(
  sections: readonly SectionBookmark[],
  next: SectionBookmark
): SectionBookmark[] {
  const exists = sections.some((s) => s.id === next.id);
  const merged = exists
    ? sections.map((s) => (s.id === next.id ? next : s))
    : [...sections, next];
  return sortSections(merged);
}

export function removeSection(
  sections: readonly SectionBookmark[],
  id: string
): SectionBookmark[] {
  return sections.filter((s) => s.id !== id);
}

export function findSectionAtTime(
  sections: readonly SectionBookmark[],
  timeSec: number
): SectionBookmark | null {
  for (const sec of sections) {
    if (timeSec >= sec.startSec - 1e-4 && timeSec < sec.endSec - 1e-4) {
      return sec;
    }
  }
  return null;
}

export function serializeSessionJson(session: PracticeSession): string {
  return JSON.stringify(session, null, 2);
}

export interface SessionParseResult {
  ok: true;
  session: PracticeSession;
}

export interface SessionParseError {
  ok: false;
  error: string;
}

export function parseSessionJson(raw: string): SessionParseResult | SessionParseError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax in session file.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Session root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1) {
    return { ok: false, error: 'Unsupported session version (expected version: 1).' };
  }
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    return { ok: false, error: 'Session is missing a valid track title.' };
  }
  if (typeof obj.durationSec !== 'number' || !Number.isFinite(obj.durationSec) || obj.durationSec <= 0) {
    return { ok: false, error: 'Session durationSec must be a positive number.' };
  }
  if (!Array.isArray(obj.sections)) {
    return { ok: false, error: 'Session sections must be an array.' };
  }

  const durationSec = obj.durationSec;
  const sections: SectionBookmark[] = [];
  for (const item of obj.sections) {
    if (!item || typeof item !== 'object') continue;
    const sec = item as Record<string, unknown>;
    if (
      typeof sec.label !== 'string' ||
      typeof sec.startSec !== 'number' ||
      typeof sec.endSec !== 'number'
    ) {
      continue;
    }
    const kind = SECTION_KINDS.includes(sec.kind as SectionKind)
      ? (sec.kind as SectionKind)
      : 'verse';
    sections.push(
      createSectionBookmark(
        {
          id: typeof sec.id === 'string' && sec.id ? sec.id : undefined,
          label: sec.label,
          kind,
          startSec: sec.startSec,
          endSec: sec.endSec,
          note: typeof sec.note === 'string' ? sec.note : undefined,
          targetSpeed: typeof sec.targetSpeed === 'number' ? sec.targetSpeed : undefined,
        },
        durationSec
      )
    );
  }

  const rawLoop = (obj.loop && typeof obj.loop === 'object'
    ? obj.loop
    : {}) as Record<string, unknown>;
  const rawStep = (obj.stepUp && typeof obj.stepUp === 'object'
    ? obj.stepUp
    : {}) as Record<string, unknown>;
  const rawMixer = (obj.mixer && typeof obj.mixer === 'object'
    ? obj.mixer
    : {}) as Record<string, unknown>;
  const rawChannels = (rawMixer.channels && typeof rawMixer.channels === 'object'
    ? rawMixer.channels
    : {}) as Record<string, Record<string, unknown>>;

  const pickCh = (k: 'vocals' | 'drums' | 'bass' | 'instruments') => {
    const ch = rawChannels[k] ?? {};
    return {
      level: typeof ch.level === 'number' && Number.isFinite(ch.level)
        ? Math.max(0, Math.min(1.5, ch.level))
        : 1,
      muted: Boolean(ch.muted),
      solo: Boolean(ch.solo),
    };
  };

  const session: PracticeSession = {
    version: 1,
    trackId: typeof obj.trackId === 'string' && obj.trackId ? obj.trackId : 'imported-track',
    title: obj.title.trim(),
    durationSec,
    bpm: typeof obj.bpm === 'number' && Number.isFinite(obj.bpm) ? obj.bpm : 120,
    offsetSec: typeof obj.offsetSec === 'number' && Number.isFinite(obj.offsetSec) ? obj.offsetSec : 0,
    ...(obj.beatGrid === 0 || obj.beatGrid === 4 || obj.beatGrid === 8
      ? { beatGrid: obj.beatGrid, snapBeats: obj.snapBeats === true } : {}),
    speed: typeof obj.speed === 'number' && Number.isFinite(obj.speed) ? obj.speed : 1.0,
    semitones: typeof obj.semitones === 'number' && Number.isFinite(obj.semitones) ? obj.semitones : 0,
    preservesPitch: obj.preservesPitch !== false,
    mirrored: Boolean(obj.mirrored),
    loop: {
      enabled: Boolean(rawLoop.enabled),
      pointA: typeof rawLoop.pointA === 'number' ? clampTime(rawLoop.pointA, durationSec) : null,
      pointB: typeof rawLoop.pointB === 'number' ? clampTime(rawLoop.pointB, durationSec) : null,
    },
    stepUp: {
      enabled: Boolean(rawStep.enabled),
      startSpeed: typeof rawStep.startSpeed === 'number' ? rawStep.startSpeed : 0.7,
      targetSpeed: typeof rawStep.targetSpeed === 'number' ? rawStep.targetSpeed : 1.0,
      stepSize: typeof rawStep.stepSize === 'number' ? rawStep.stepSize : 0.05,
      repeatsPerStep: typeof rawStep.repeatsPerStep === 'number' ? rawStep.repeatsPerStep : 2,
    },
    mixer: {
      mode: rawMixer.mode === 'stems' ? 'stems' : 'dsp',
      vocalSuppressDepth:
        typeof rawMixer.vocalSuppressDepth === 'number'
          ? Math.max(0, Math.min(1, rawMixer.vocalSuppressDepth))
          : 0.75,
      channels: {
        vocals: pickCh('vocals'),
        drums: pickCh('drums'),
        bass: pickCh('bass'),
        instruments: pickCh('instruments'),
      },
    },
    sections: sortSections(sections),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
  };

  return { ok: true, session };
}

/**
 * Exports a clean Markdown rehearsal cue sheet for dancers & musicians.
 */
export function exportCueSheetMarkdown(session: PracticeSession): string {
  const lines: string[] = [
    `# LoopDeck Practice Cue Sheet — ${session.title}`,
    '',
    `- **Duration**: ${formatTimecode(session.durationSec)}`,
    `- **Tempo**: ${session.bpm} BPM (Practice Speed: ${session.speed.toFixed(2)}×, Key: ${session.semitones >= 0 ? `+${session.semitones}` : session.semitones} st)`,
    `- **Mirror Flip**: ${session.mirrored ? 'ON' : 'OFF'}`,
    `- **A-B Loop**: ${
      session.loop.pointA !== null && session.loop.pointB !== null
        ? `${formatTimecode(session.loop.pointA)} → ${formatTimecode(session.loop.pointB)} (${session.loop.enabled ? 'Active' : 'Saved'})`
        : 'None'
    }`,
    `- **Step-Up Trainer**: ${
      session.stepUp.enabled
        ? `${session.stepUp.startSpeed.toFixed(2)}× → ${session.stepUp.targetSpeed.toFixed(2)}× (+${session.stepUp.stepSize.toFixed(2)}× every ${session.stepUp.repeatsPerStep} loops)`
        : 'Off'
    }`,
    '',
    '## Sections',
    '',
    '| # | Section | Kind | Start | End | Target Speed | Notes |',
    '|---|---------|------|-------|-----|--------------|-------|',
  ];

  session.sections.forEach((sec, idx) => {
    const safeNote = (sec.note ?? '—').replace(/\|/g, '\\|');
    const safeLabel = sec.label.replace(/\|/g, '\\|');
    const speedCell = sec.targetSpeed ? `${sec.targetSpeed.toFixed(2)}×` : '—';
    lines.push(
      `| ${idx + 1} | ${safeLabel} | ${sec.kind} | ${formatTimecode(sec.startSec)} | ${formatTimecode(sec.endSec)} | ${speedCell} | ${safeNote} |`
    );
  });

  lines.push('');
  lines.push(`*Exported by LoopDeck v0.1.0 (${session.updatedAt})*`);
  return lines.join('\n');
}

function csvEscape(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

/**
 * Exports timestamped sections as RFC 4180 CSV.
 */
export function exportCueSheetCsv(session: PracticeSession): string {
  const rows = [
    ['index', 'label', 'kind', 'start_sec', 'end_sec', 'start_tc', 'end_tc', 'target_speed', 'note'],
    ...session.sections.map((sec, idx) => [
      String(idx + 1),
      sec.label,
      sec.kind,
      sec.startSec.toFixed(2),
      sec.endSec.toFixed(2),
      formatTimecode(sec.startSec),
      formatTimecode(sec.endSec),
      sec.targetSpeed ? sec.targetSpeed.toFixed(2) : '',
      sec.note ?? '',
    ]),
  ];

  return rows.map((r) => r.map(csvEscape).join(',')).join('\n');
}

export function saveSessionToStorage(
  session: PracticeSession,
  storage?: Pick<Storage, 'setItem'>
): boolean {
  const target = storage ?? (typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : undefined);
  if (!target) return false;
  try {
    target.setItem(`${STORAGE_PREFIX}${session.trackId}`, serializeSessionJson(session));
    return true;
  } catch {
    return false;
  }
}

export function loadSessionFromStorage(
  trackId: string,
  storage?: Pick<Storage, 'getItem'>
): PracticeSession | null {
  const target = storage ?? (typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : undefined);
  if (!target) return null;
  try {
    const raw = target.getItem(`${STORAGE_PREFIX}${trackId}`);
    if (!raw) return null;
    const res = parseSessionJson(raw);
    return res.ok ? res.session : null;
  } catch {
    return null;
  }
}
