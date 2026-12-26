import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  STEM_IDS,
  type PracticeSession,
  type StemId,
} from '../engine/types.js';
import {
  createSectionBookmark,
  exportCueSheetCsv,
  exportCueSheetMarkdown,
  parseSessionJson,
  serializeSessionJson,
} from '../engine/sections.js';
import {
  DEMO_TRACKS,
  encodeWavPcm16,
  generateProceduralDemoStems,
  mixStemsToStereo,
  type DemoTrackId,
} from '../engine/demo-track.js';

export interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

export function parseCliArgs(argv: readonly string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith('--')) {
      const body = token.slice(2);
      const eqIdx = body.indexOf('=');
      if (eqIdx !== -1) {
        flags[body.slice(0, eqIdx)] = body.slice(eqIdx + 1);
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) {
          flags[body] = next;
          i += 1;
        } else {
          flags[body] = true;
        }
      }
    } else if (token.startsWith('-') && token.length === 2) {
      const shortKey = token.slice(1);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) {
        flags[shortKey] = next;
        i += 1;
      } else {
        flags[shortKey] = true;
      }
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

export function getStringFlag(
  flags: Record<string, string | boolean>,
  keys: readonly string[],
  fallback?: string
): string | undefined {
  for (const k of keys) {
    const val = flags[k];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return fallback;
}

export function getBoolFlag(
  flags: Record<string, string | boolean>,
  keys: readonly string[]
): boolean {
  return keys.some((k) => flags[k] === true || flags[k] === 'true' || flags[k] === '1');
}

export interface StemSeparationPlan {
  inputPath: string;
  outDir: string;
  model: string;
  needsVideoAudioExtract: boolean;
  extractedWavPath: string | null;
  ffmpegArgs: string[] | null;
  demucsArgs: string[];
  expectedStems: Record<StemId, string>;
}

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.avi']);

/**
 * Constructs safe, shell-free argv arrays for optional local FFmpeg + Demucs 4-stem separation.
 */
export function buildStemSeparationPlan(
  inputFile: string,
  options: { outDir?: string; model?: string } = {}
): StemSeparationPlan {
  const inputPath = resolve(inputFile);
  const ext = extname(inputPath).toLowerCase();
  const baseName = basename(inputPath, ext);
  const outDir = resolve(options.outDir ?? join(process.cwd(), 'loopdeck-stems', baseName));
  const model = (options.model ?? 'htdemucs').replace(/[^a-zA-Z0-9_.-]/g, '');
  const needsVideoAudioExtract = VIDEO_EXTS.has(ext);
  const extractedWavPath = needsVideoAudioExtract ? join(outDir, `${baseName}.extracted.wav`) : null;
  const demucsInput = extractedWavPath ?? inputPath;
  const demucsTrackDir = join(outDir, model, basename(demucsInput, extname(demucsInput)));

  const ffmpegArgs = needsVideoAudioExtract
    ? [
        '-y',
        '-i',
        inputPath,
        '-vn',
        '-acodec',
        'pcm_s16le',
        '-ar',
        '44100',
        '-ac',
        '2',
        extractedWavPath!,
      ]
    : null;

  const demucsArgs = ['-n', model, '--out', outDir, demucsInput];

  return {
    inputPath,
    outDir,
    model,
    needsVideoAudioExtract,
    extractedWavPath,
    ffmpegArgs,
    demucsArgs,
    expectedStems: {
      vocals: join(demucsTrackDir, 'vocals.wav'),
      drums: join(demucsTrackDir, 'drums.wav'),
      bass: join(demucsTrackDir, 'bass.wav'),
      instruments: join(demucsTrackDir, 'other.wav'),
    },
  };
}

/**
 * Discovers separated stem audio files inside a local directory by canonical Demucs/UVR naming.
 */
export function detectStemFilesInDir(dirPath: string): Partial<Record<StemId, string>> {
  const absDir = resolve(dirPath);
  if (!existsSync(absDir)) return {};
  const entries = readdirSync(absDir);
  const found: Partial<Record<StemId, string>> = {};

  for (const name of entries) {
    if (!/\.(wav|mp3|flac|m4a|ogg)$/i.test(name)) continue;
    const low = name.toLowerCase();
    const full = join(absDir, name);
    if (!found.vocals && /(vocal|voice|acapella)/.test(low)) {
      found.vocals = full;
    } else if (!found.drums && /(drum|perc|rhythm)/.test(low)) {
      found.drums = full;
    } else if (!found.bass && /(bass|sub)/.test(low)) {
      found.bass = full;
    } else if (!found.instruments && /(other|inst|music|accompaniment|synth|guitar)/.test(low)) {
      found.instruments = full;
    }
  }

  return found;
}

export function createPracticeSessionFromMedia(
  mediaPath: string,
  options: { title?: string; bpm?: number; durationSec?: number } = {}
): PracticeSession {
  const abs = resolve(mediaPath);
  const base = basename(abs, extname(abs));
  const title = options.title?.trim() || base;
  const durationSec = Math.max(4, options.durationSec ?? 60);
  const bpm = options.bpm ?? 120;
  const trackId = base.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'track';

  return {
    version: 1,
    trackId,
    title,
    durationSec,
    bpm,
    offsetSec: 0,
    speed: 0.85,
    semitones: 0,
    preservesPitch: true,
    mirrored: true,
    loop: {
      enabled: true,
      pointA: 0,
      pointB: Math.min(durationSec, 8),
    },
    stepUp: {
      enabled: true,
      startSpeed: 0.7,
      targetSpeed: 1.0,
      stepSize: 0.05,
      repeatsPerStep: 2,
    },
    mixer: {
      mode: 'dsp',
      vocalSuppressDepth: 0.85,
      channels: {
        vocals: { level: 1, muted: false, solo: false },
        drums: { level: 1, muted: false, solo: false },
        bass: { level: 1, muted: false, solo: false },
        instruments: { level: 1, muted: false, solo: false },
      },
    },
    sections: [
      createSectionBookmark(
        { label: 'Intro', kind: 'intro', startSec: 0, endSec: Math.min(durationSec, durationSec * 0.2) },
        durationSec
      ),
      createSectionBookmark(
        { label: 'Verse', kind: 'verse', startSec: durationSec * 0.2, endSec: durationSec * 0.55 },
        durationSec
      ),
      createSectionBookmark(
        { label: 'Chorus', kind: 'chorus', startSec: durationSec * 0.55, endSec: durationSec * 0.8 },
        durationSec
      ),
      createSectionBookmark(
        { label: 'Dance Break', kind: 'dance-break', startSec: durationSec * 0.8, endSec: durationSec },
        durationSec
      ),
    ],
    updatedAt: new Date().toISOString(),
  };
}

export interface BundleManifestFile {
  name: string;
  bytes: number;
  sha256: string;
}

export interface PracticeBundleResult {
  outDir: string;
  sessionTitle: string;
  files: BundleManifestFile[];
}

function sha256File(filePath: string): string {
  const hash = createHash('sha256');
  hash.update(readFileSync(filePath));
  return hash.digest('hex');
}

/**
 * Bundles a practice session JSON + formatted Markdown/CSV cue sheets + any sibling stems
 * into a self-contained offline directory with SHA-256 manifest.
 */
export function bundlePracticeSession(
  sessionFilePath: string,
  outDir: string
): PracticeBundleResult {
  const absSession = resolve(sessionFilePath);
  const raw = readFileSync(absSession, 'utf8');
  const parsed = parseSessionJson(raw);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }

  const session = parsed.session;
  const absOut = resolve(outDir);
  mkdirSync(absOut, { recursive: true });

  const sessionOut = join(absOut, 'loopdeck.session.json');
  const mdOut = join(absOut, 'cuesheet.md');
  const csvOut = join(absOut, 'sections.csv');

  writeFileSync(sessionOut, serializeSessionJson(session), 'utf8');
  writeFileSync(mdOut, exportCueSheetMarkdown(session), 'utf8');
  writeFileSync(csvOut, exportCueSheetCsv(session), 'utf8');

  const writtenPaths: string[] = [sessionOut, mdOut, csvOut];

  // Auto-include any sibling stem audio files alongside the source session file
  const siblingStems = detectStemFilesInDir(resolve(absSession, '..'));
  const stemsOutDir = join(absOut, 'stems');
  for (const id of STEM_IDS) {
    const src = siblingStems[id];
    if (src && existsSync(src)) {
      mkdirSync(stemsOutDir, { recursive: true });
      const dest = join(stemsOutDir, `${id}${extname(src).toLowerCase()}`);
      copyFileSync(src, dest);
      writtenPaths.push(dest);
    }
  }

  const files: BundleManifestFile[] = writtenPaths.map((p) => ({
    name: p.slice(absOut.length + 1).replace(/\\/g, '/'),
    bytes: statSync(p).size,
    sha256: sha256File(p),
  }));

  const manifestPath = join(absOut, 'manifest.json');
  writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        generator: 'loopdeck@0.1.0',
        trackId: session.trackId,
        title: session.title,
        bundledAt: new Date().toISOString(),
        files,
      },
      null,
      2
    ),
    'utf8'
  );

  return {
    outDir: absOut,
    sessionTitle: session.title,
    files,
  };
}

/**
 * Writes the built-in procedural 4-stem WAV files + stereo mix + session JSON to disk.
 */
export function writeDemoStemPack(
  outDir: string,
  demoId: DemoTrackId = 'urban-120'
): { outDir: string; files: string[]; sessionPath: string } {
  const absOut = resolve(outDir);
  mkdirSync(absOut, { recursive: true });

  const meta = DEMO_TRACKS[demoId];
  const generated = generateProceduralDemoStems(demoId, 22050);
  const files: string[] = [];

  for (const id of STEM_IDS) {
    const wav = encodeWavPcm16(generated.stems[id], null, generated.sampleRate);
    const outPath = join(absOut, `${id}.wav`);
    writeFileSync(outPath, wav);
    files.push(outPath);
  }

  const stereoMix = mixStemsToStereo(generated.stems, {
    vocals: 1,
    drums: 1,
    bass: 1,
    instruments: 1,
  });
  const mixPath = join(absOut, 'full-mix.wav');
  writeFileSync(mixPath, encodeWavPcm16(stereoMix.left, stereoMix.right, generated.sampleRate));
  files.push(mixPath);

  const session: PracticeSession = {
    version: 1,
    trackId: `demo-${demoId}`,
    title: meta.title.en,
    durationSec: meta.durationSec,
    bpm: meta.bpm,
    offsetSec: 0,
    speed: 0.85,
    semitones: 0,
    preservesPitch: true,
    mirrored: true,
    loop: {
      enabled: true,
      pointA: meta.defaultLoop.pointA,
      pointB: meta.defaultLoop.pointB,
    },
    stepUp: {
      enabled: true,
      startSpeed: 0.7,
      targetSpeed: 1.0,
      stepSize: 0.05,
      repeatsPerStep: 2,
    },
    mixer: {
      mode: 'stems',
      vocalSuppressDepth: 0.85,
      channels: {
        vocals: { level: 1, muted: false, solo: false },
        drums: { level: 1, muted: false, solo: false },
        bass: { level: 1, muted: false, solo: false },
        instruments: { level: 1, muted: false, solo: false },
      },
    },
    sections: meta.sections.en,
    updatedAt: new Date().toISOString(),
  };

  const sessionPath = join(absOut, 'loopdeck.session.json');
  writeFileSync(sessionPath, serializeSessionJson(session), 'utf8');
  files.push(sessionPath);

  const mdPath = join(absOut, 'cuesheet.md');
  writeFileSync(mdPath, exportCueSheetMarkdown(session), 'utf8');
  files.push(mdPath);

  return { outDir: absOut, files, sessionPath };
}

export interface ToolCheckResult {
  name: string;
  available: boolean;
  version: string | null;
}

export function checkLocalToolchain(): ToolCheckResult[] {
  const probe = (cmd: string, args: string[]): ToolCheckResult => {
    const res = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000 });
    if (res.error || res.status !== 0) {
      return { name: cmd, available: false, version: null };
    }
    const firstLine = (res.stdout || res.stderr || '').trim().split(/\r?\n/)[0] ?? '';
    return { name: cmd, available: true, version: firstLine || 'detected' };
  };

  return [
    { name: 'node', available: true, version: process.version },
    probe('ffmpeg', ['-version']),
    probe('demucs', ['--help']),
    probe('python3', ['--version']),
  ];
}
