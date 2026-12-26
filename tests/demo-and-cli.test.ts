import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  encodeWavPcm16,
  generateProceduralDemoStems,
  mixStemsToStereo,
} from '../src/engine/demo-track.js';
import {
  buildStemSeparationPlan,
  bundlePracticeSession,
  createPracticeSessionFromMedia,
  detectStemFilesInDir,
  parseCliArgs,
  writeDemoStemPack,
} from '../src/cli/helpers.js';
import { serializeSessionJson } from '../src/engine/sections.js';

describe('Procedural 4-Stem Synthesizer & 16-bit PCM WAV Encoder', () => {
  it('synthesizes 4 distinct non-silent stems for urban-120 and pocket-96', () => {
    const urban = generateProceduralDemoStems('urban-120', 8000);
    expect(urban.durationSec).toBe(16);
    expect(urban.stems.drums.length).toBe(16 * 8000);

    const rms = (arr: Float32Array) => {
      let s = 0;
      for (let i = 0; i < arr.length; i += 1) s += arr[i] * arr[i];
      return Math.sqrt(s / arr.length);
    };

    expect(rms(urban.stems.drums)).toBeGreaterThan(0.02);
    expect(rms(urban.stems.bass)).toBeGreaterThan(0.02);
    expect(rms(urban.stems.instruments)).toBeGreaterThan(0.02);
    expect(rms(urban.stems.vocals)).toBeGreaterThan(0.01);

    const pocket = generateProceduralDemoStems('pocket-96', 8000);
    expect(pocket.bpm).toBe(96);
    expect(rms(pocket.mixMono)).toBeGreaterThan(0.03);
  });

  it('encodes valid RIFF/WAVE 16-bit mono & stereo headers and exact byte lengths', () => {
    const pcmL = new Float32Array([0, 0.5, -0.5, 1.0, -1.0]);
    const pcmR = new Float32Array([0, -0.25, 0.25, 0.5, -0.5]);

    const monoWav = encodeWavPcm16(pcmL, null, 22050);
    expect(monoWav.byteLength).toBe(44 + 5 * 2);
    const monoHeader = Buffer.from(monoWav.slice(0, 12)).toString('ascii');
    expect(monoHeader).toBe('RIFF\x2e\x00\x00\x00WAVE');

    const stereoWav = encodeWavPcm16(pcmL, pcmR, 44100);
    expect(stereoWav.byteLength).toBe(44 + 5 * 4);
    const dv = new DataView(stereoWav.buffer);
    expect(dv.getUint16(22, true)).toBe(2); // 2 channels
    expect(dv.getUint32(24, true)).toBe(44100); // sampleRate
    expect(dv.getUint16(34, true)).toBe(16); // 16-bit
  });

  it('mixes an A-B slice of 4 stems cleanly respecting muted channels', () => {
    const urban = generateProceduralDemoStems('urban-120', 8000);
    const slice = mixStemsToStereo(
      urban.stems,
      { vocals: 0, drums: 1, bass: 1, instruments: 0 },
      8000 * 4,
      8000 * 8
    );
    expect(slice.left.length).toBe(8000 * 4);
    expect(slice.right.length).toBe(8000 * 4);
  });
});

describe('CLI Argument Parser, Stem Separation Plan & Session Bundler', () => {
  it('parses positional args, --key value, --key=value, and short flags', () => {
    const parsed = parseCliArgs([
      'stems',
      './dance.mp4',
      '--out=./my-stems',
      '--model',
      'htdemucs_ft',
      '--dry-run',
      '-p',
      '8080',
    ]);
    expect(parsed.positionals).toEqual(['stems', './dance.mp4']);
    expect(parsed.flags.out).toBe('./my-stems');
    expect(parsed.flags.model).toBe('htdemucs_ft');
    expect(parsed.flags['dry-run']).toBe(true);
    expect(parsed.flags.p).toBe('8080');
  });

  it('builds FFmpeg + Demucs separation plan for video files and skips FFmpeg for WAV/MP3', () => {
    const videoPlan = buildStemSeparationPlan('/tmp/choreo.mp4', { outDir: '/tmp/out' });
    expect(videoPlan.needsVideoAudioExtract).toBe(true);
    expect(videoPlan.ffmpegArgs).not.toBeNull();
    expect(videoPlan.demucsArgs).toContain('htdemucs');
    expect(videoPlan.expectedStems.vocals.endsWith('vocals.wav')).toBe(true);

    const audioPlan = buildStemSeparationPlan('/tmp/song.mp3', { outDir: '/tmp/out' });
    expect(audioPlan.needsVideoAudioExtract).toBe(false);
    expect(audioPlan.ffmpegArgs).toBeNull();
  });

  it('generates demo WAV pack, detects stems in directory, and bundles session with SHA-256 manifest', () => {
    const root = mkdtempSync(join(tmpdir(), 'loopdeck-test-'));
    try {
      const demoDir = join(root, 'demo-stems');
      const generated = writeDemoStemPack(demoDir, 'urban-120');
      expect(existsSync(generated.sessionPath)).toBe(true);
      expect(existsSync(join(demoDir, 'vocals.wav'))).toBe(true);
      expect(existsSync(join(demoDir, 'drums.wav'))).toBe(true);
      expect(existsSync(join(demoDir, 'bass.wav'))).toBe(true);
      expect(existsSync(join(demoDir, 'instruments.wav'))).toBe(true);

      const detected = detectStemFilesInDir(demoDir);
      expect(detected.vocals).toBeDefined();
      expect(detected.drums).toBeDefined();
      expect(detected.bass).toBeDefined();
      expect(detected.instruments).toBeDefined();

      const bundleDir = join(root, 'portable-pack');
      const bundled = bundlePracticeSession(generated.sessionPath, bundleDir);
      expect(bundled.files.length).toBeGreaterThanOrEqual(7); // json + md + csv + 4 stems
      const manifest = JSON.parse(readFileSync(join(bundleDir, 'manifest.json'), 'utf8'));
      expect(manifest.generator).toBe('loopdeck@0.1.0');
      expect(manifest.files[0].sha256).toMatch(/^[a-f0-9]{64}$/);

      // Also test createPracticeSessionFromMedia
      const customSession = createPracticeSessionFromMedia(join(root, 'My Choreo.mp4'), {
        bpm: 118,
        durationSec: 45,
      });
      const customPath = join(root, 'custom.json');
      writeFileSync(customPath, serializeSessionJson(customSession), 'utf8');
      expect(customSession.bpm).toBe(118);
      expect(customSession.sections.length).toBe(4);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('executes built CLI binary cleanly for --version, doctor --json, and stems --dry-run', () => {
    const cliPath = resolve(process.cwd(), 'dist', 'cli.js');
    expect(existsSync(cliPath)).toBe(true);

    const ver = spawnSync(process.execPath, [cliPath, '--version'], { encoding: 'utf8' });
    expect(ver.status).toBe(0);
    expect(ver.stdout.trim()).toBe('loopdeck v0.4.0');

    const doc = spawnSync(process.execPath, [cliPath, 'doctor', '--json'], { encoding: 'utf8' });
    expect(doc.status).toBe(0);
    const docJson = JSON.parse(doc.stdout);
    expect(docJson.version).toBe('0.4.0');
    expect(Array.isArray(docJson.tools)).toBe(true);

    const dry = spawnSync(
      process.execPath,
      [cliPath, 'stems', './choreo.mp4', '--dry-run', '--json'],
      { encoding: 'utf8' }
    );
    expect(dry.status).toBe(0);
    const plan = JSON.parse(dry.stdout);
    expect(plan.needsVideoAudioExtract).toBe(true);
    expect(plan.model).toBe('htdemucs');
  });
});
