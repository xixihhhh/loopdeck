#!/usr/bin/env node
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  buildStemSeparationPlan,
  bundlePracticeSession,
  checkLocalToolchain,
  createPracticeSessionFromMedia,
  getBoolFlag,
  getStringFlag,
  parseCliArgs,
  writeDemoStemPack,
} from './cli/helpers.js';
import {
  exportCueSheetCsv,
  exportCueSheetMarkdown,
  parseSessionJson,
  serializeSessionJson,
} from './engine/sections.js';
import type { DemoTrackId } from './engine/demo-track.js';

const VERSION = '0.2.0';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
};

function printHelp(): void {
  console.log(`
LoopDeck v${VERSION} — Offline Dance Mirror, 4-Fader Stem Mixer & A-B Practice Deck

USAGE
  loopdeck <command> [options]

COMMANDS
  serve [--port 4173] [--host 127.0.0.1]
      Start a zero-dependency local server for the offline LoopDeck Web Studio.

  stems <media-file> [--out ./loopdeck-stems] [--model htdemucs] [--dry-run] [--json]
      Separate any local video/audio into 4 synchronized WAV stems (Vocals/Drums/Bass/Other)
      using local FFmpeg + Demucs, plus generate a ready-to-import loopdeck.session.json.

  session init <media-file> [--bpm 120] [--duration 60] [--title "..."] [--out session.json]
      Create a LoopDeck practice session JSON with starter color-coded sections.

  session export <session.json> [--format md|csv|json] [--out file]
      Export a practice session to a Markdown cue sheet, CSV section table, or canonical JSON.

  session bundle <session.json> [--out ./practice-pack]
      Package session JSON, cue sheets, and discovered stems with SHA-256 manifest.

  demo [--out ./loopdeck-demo-stems] [--track urban-120|pocket-96]
      Generate real procedural 4-stem WAV files + stereo mix + session JSON on disk.

  doctor [--json]
      Check local Node.js, FFmpeg, Demucs, and Python readiness.

FLAGS
  -h, --help       Show this help message
  -v, --version    Show LoopDeck version
`);
}

function runServe(flags: Record<string, string | boolean>): void {
  const port = Number(getStringFlag(flags, ['port', 'p'], '4173')) || 4173;
  const host = getStringFlag(flags, ['host'], '127.0.0.1') ?? '127.0.0.1';
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const studioDir = resolve(__dirname, '..', 'docs');

  if (!existsSync(join(studioDir, 'index.html'))) {
    console.error(`LoopDeck Web Studio bundle not found at ${studioDir}. Run "npm run build" first.`);
    process.exit(1);
  }

  const server = createServer((req, res) => {
    const rawUrl = (req.url ?? '/').split('?')[0];
    const relPath = normalize(decodeURIComponent(rawUrl === '/' ? '/index.html' : rawUrl)).replace(
      /^(\.\.(\/|\\|$))+/,
      ''
    );
    let target = resolve(studioDir, `.${relPath.startsWith('/') ? relPath : `/${relPath}`}`);
    if (!target.startsWith(studioDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (existsSync(target) && statSync(target).isDirectory()) {
      target = join(target, 'index.html');
    }
    if (!existsSync(target)) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    const ext = extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(readFileSync(target));
  });

  server.listen(port, host, () => {
    console.log(`LoopDeck Offline Studio running at http://${host}:${port}/`);
    console.log('100% local in-browser processing — zero cloud upload. Press Ctrl+C to stop.');
  });
}

function runStems(positionals: string[], flags: Record<string, string | boolean>): void {
  const inputFile = positionals[1];
  if (!inputFile) {
    console.error('Usage: loopdeck stems <media-file> [--out ./stems] [--model htdemucs] [--dry-run]');
    process.exit(1);
  }

  const outDir = getStringFlag(flags, ['out', 'o']);
  const model = getStringFlag(flags, ['model', 'm'], 'htdemucs');
  const dryRun = getBoolFlag(flags, ['dry-run']);
  const asJson = getBoolFlag(flags, ['json']);
  const plan = buildStemSeparationPlan(inputFile, { outDir, model });

  if (dryRun) {
    if (asJson) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      console.log('LoopDeck 4-Stem Separation Plan (dry-run):');
      console.log(`  Input:  ${plan.inputPath}`);
      console.log(`  Output: ${plan.outDir}`);
      console.log(`  Model:  ${plan.model}`);
      if (plan.ffmpegArgs) {
        console.log(`  Step 1: ffmpeg ${plan.ffmpegArgs.join(' ')}`);
      }
      console.log(`  Step ${plan.ffmpegArgs ? 2 : 1}: demucs ${plan.demucsArgs.join(' ')}`);
      console.log('  Expected stems:');
      for (const [stem, path] of Object.entries(plan.expectedStems)) {
        console.log(`    - ${stem}: ${path}`);
      }
    }
    return;
  }

  if (!existsSync(plan.inputPath)) {
    console.error(`Input media file not found: ${plan.inputPath}`);
    process.exit(1);
  }

  mkdirSync(plan.outDir, { recursive: true });

  if (plan.ffmpegArgs) {
    const ff = spawnSync('ffmpeg', plan.ffmpegArgs, { stdio: 'inherit' });
    if (ff.error || ff.status !== 0) {
      console.error('FFmpeg audio extraction failed. Install ffmpeg (`brew install ffmpeg`) and retry.');
      process.exit(1);
    }
  }

  const dm = spawnSync('demucs', plan.demucsArgs, { stdio: 'inherit' });
  if (dm.error || dm.status !== 0) {
    console.error(
      'Demucs failed or is not installed. Install locally with: pip install demucs'
    );
    process.exit(1);
  }

  const session = createPracticeSessionFromMedia(plan.inputPath);
  session.mixer.mode = 'stems';
  const sessionPath = join(plan.outDir, 'loopdeck.session.json');
  writeFileSync(sessionPath, serializeSessionJson(session), 'utf8');

  if (asJson) {
    console.log(JSON.stringify({ ok: true, sessionPath, stems: plan.expectedStems }, null, 2));
  } else {
    console.log(`4-stem separation complete. Session manifest written to: ${sessionPath}`);
  }
}

function runSession(positionals: string[], flags: Record<string, string | boolean>): void {
  const sub = positionals[1];

  if (sub === 'init') {
    const mediaFile = positionals[2];
    if (!mediaFile) {
      console.error('Usage: loopdeck session init <media-file> [--bpm 120] [--out session.json]');
      process.exit(1);
    }
    const bpm = Number(getStringFlag(flags, ['bpm'], '120')) || 120;
    const durationSec = Number(getStringFlag(flags, ['duration'], '60')) || 60;
    const title = getStringFlag(flags, ['title']);
    const outPath = resolve(getStringFlag(flags, ['out', 'o'], 'loopdeck.session.json')!);
    const session = createPracticeSessionFromMedia(mediaFile, { title, bpm, durationSec });
    writeFileSync(outPath, serializeSessionJson(session), 'utf8');
    console.log(`Created practice session: ${outPath}`);
    return;
  }

  if (sub === 'export') {
    const sessionPath = positionals[2];
    if (!sessionPath || !existsSync(resolve(sessionPath))) {
      console.error('Usage: loopdeck session export <session.json> [--format md|csv|json] [--out file]');
      process.exit(1);
    }
    const parsed = parseSessionJson(readFileSync(resolve(sessionPath), 'utf8'));
    if (!parsed.ok) {
      console.error(`Invalid session JSON: ${parsed.error}`);
      process.exit(1);
    }
    const format = (getStringFlag(flags, ['format', 'f'], 'md') ?? 'md').toLowerCase();
    let content = '';
    if (format === 'csv') content = exportCueSheetCsv(parsed.session);
    else if (format === 'json') content = serializeSessionJson(parsed.session);
    else content = exportCueSheetMarkdown(parsed.session);

    const outPath = getStringFlag(flags, ['out', 'o']);
    if (outPath) {
      writeFileSync(resolve(outPath), content, 'utf8');
      console.log(`Exported ${format.toUpperCase()} cue sheet to ${resolve(outPath)}`);
    } else {
      console.log(content);
    }
    return;
  }

  if (sub === 'bundle') {
    const sessionPath = positionals[2];
    if (!sessionPath || !existsSync(resolve(sessionPath))) {
      console.error('Usage: loopdeck session bundle <session.json> [--out ./practice-pack]');
      process.exit(1);
    }
    const outDir = getStringFlag(flags, ['out', 'o'], './loopdeck-practice-pack')!;
    const result = bundlePracticeSession(sessionPath, outDir);
    console.log(`Bundled "${result.sessionTitle}" (${result.files.length} files) → ${result.outDir}`);
    return;
  }

  console.error('Unknown session subcommand. Expected: init | export | bundle');
  process.exit(1);
}

function runDemo(flags: Record<string, string | boolean>): void {
  const outDir = getStringFlag(flags, ['out', 'o'], './loopdeck-demo-stems')!;
  const rawTrack = getStringFlag(flags, ['track'], 'urban-120');
  const track: DemoTrackId = rawTrack === 'pocket-96' ? 'pocket-96' : 'urban-120';
  const result = writeDemoStemPack(outDir, track);
  console.log(`Generated ${track} 4-stem WAV demo pack (${result.files.length} files) → ${result.outDir}`);
}

function runDoctor(flags: Record<string, string | boolean>): void {
  const results = checkLocalToolchain();
  if (getBoolFlag(flags, ['json'])) {
    console.log(JSON.stringify({ version: VERSION, tools: results }, null, 2));
    return;
  }
  console.log(`LoopDeck v${VERSION} Local Environment Doctor`);
  for (const r of results) {
    const badge = r.available ? '[OK]  ' : '[MISS]';
    console.log(`  ${badge} ${r.name.padEnd(8)} ${r.version ?? 'not found in PATH (optional for stem separation)'}`);
  }
}

function main(): void {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  if (getBoolFlag(flags, ['v', 'version'])) {
    console.log(`loopdeck v${VERSION}`);
    return;
  }
  if (positionals.length === 0 || getBoolFlag(flags, ['h', 'help'])) {
    printHelp();
    return;
  }

  const cmd = positionals[0];
  switch (cmd) {
    case 'serve':
      runServe(flags);
      break;
    case 'stems':
      runStems(positionals, flags);
      break;
    case 'session':
      runSession(positionals, flags);
      break;
    case 'demo':
      runDemo(flags);
      break;
    case 'doctor':
      runDoctor(flags);
      break;
    default:
      console.error(`Unknown command: "${cmd}". Run "loopdeck --help" for usage.`);
      process.exit(1);
  }
}

main();
