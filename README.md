<div align="center">

<svg width="48" height="48" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <rect width="32" height="32" rx="6" fill="#09090B" stroke="#222226"/>
  <path d="M6 10v12M26 10v12M6 10h3M6 22h3M26 10h-3M26 22h-3" stroke="#F4F4F5" stroke-width="2" stroke-linecap="square" fill="none"/>
  <path d="M11 16h2v-4h2v8h2v-6h2v4h2" stroke="#F97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>

# LoopDeck · 扒练台

**100% Local-First Offline Dance Mirror, Real-Time 4-Fader Stem/EQ Mixer, Pitch-Preserving Speed Trainer & A-B Loop Practice Deck.**

Zero cloud upload · Unlimited local tracks · Free MIT alternative to Moises.ai ($48–$300/yr) & paid Dance Mirror apps.

[Live Offline Web Studio](https://xixihhhh.github.io/loopdeck/) · [简体中文文档](./README.zh-CN.md) · [CLI Usage](#cli-usage) · [Keyboard Shortcuts](#keyboard-shortcuts)

[![CI](https://github.com/xixihhhh/loopdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/xixihhhh/loopdeck/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/xixihhhh/loopdeck?color=F97316)](https://github.com/xixihhhh/loopdeck/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E.svg)](./LICENSE)
[![Zero Upload](https://img.shields.io/badge/Privacy-100%25%20Local%20RAM-18181B.svg)](#local-first-privacy)

</div>

---

### Interactive Demo — Dance Mirror (`M`), 4-Fader Stem Mix & Speed Ramp (`0.70× → 1.00×`)

![LoopDeck v0.2.0 Live Interactive Demo](./docs/assets/demo.gif)

![LoopDeck Studio Obsidian — Dance Mirror, 4-Fader Stem Mixer, Step-Up Tempo Trainer & High-DPI A-B Waveform](./docs/assets/studio-obsidian.png)

## Why LoopDeck?

Dancers, choreographers, singers, guitarists, and drummers spend hours looping tricky 8-counts, mirroring choreography, isolating drums or vocals, and ramping tempo from `70%` back up to `100%`. Existing tools either charge **$48–$300/year**, cap uploads at 5 songs/month, or upload private studio videos to remote servers.

**LoopDeck** runs **entirely in local browser RAM** (Web Audio API + 60fps High-DPI Canvas) with an optional zero-dependency Node CLI (`npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck`) for local Demucs 4-stem preprocessing and offline session bundling. Inspect external requests reported by your browser, or open the dropzone **Video Format & Local Prep Tip** popover for iPhone `.mov` / Bilibili / YouTube local MP4/WAV & Demucs prep guidance.

| Capability | LoopDeck (MIT) | Moises.ai ($48–$300/yr) | Paid Dance Mirror Apps |
| :--- | :---: | :---: | :---: |
| **100% Offline PWA / Zero Cloud Upload** | Yes (Installable PWA + `sw.js` + CLI) | Cloud upload required | Partial |
| **Unlimited Local Video & Audio Files** | Unlimited | Free tier capped | Varies |
| **60fps Dance Mirror + Side-by-Side Webcam (`W`)** | Built-in (`M`, `W`, `[` / `]`, 3.0×) | No video mirror | Video only (no stems) |
| **Real-Time 4-Fader Stem & Mid-Side EQ Mixer** | 4-Stem Sync + Zero-Wait DSP | Cloud stems only | None |
| **Auto Step-Up Tempo Ramp + Pitch Lock** | Built-in (`0.25×–1.50×`) | Paid tier | Basic speed only |
| **Export Trimmed A-B Practice Loop WAV (Stems + Speed)** | Built-in OLA time-stretch `.wav` | Paid tier | None |
| **Practice Session Log & Tempo Mastery Tracker** | Built-in `localStorage` + CSV | None | None |
| **Auto BPM Detector + Full-Stage Visual Count-In (`4·3·2·1`)** | Pure-local onset-flux BPM + `½×`/`2×` + 3m stage overlay (`C`, `T`) | Paid tier | Rare |
| **Bilingual EN / 简体中文 + Obsidian / Alabaster** | Built-in | Partial | Partial |

---

## Core Features

### 1. 60fps Dance Mirror, Region Zoom & Local Side-by-Side Webcam Compare (`W`)
- **Horizontal Mirror Flip (`M`)** with unmistakable hardware orientation indicator (`L ⇄ R`).
- **Local Side-by-Side Webcam Mirror Compare (`W`)**: Optional 100% local `getUserMedia` camera pane mirrored side-by-side next to the choreography video to check posture & isolations in real time (zero cloud upload, graceful permission/no-camera state).
- **Smooth Zoom (`1.0×–3.0×`) + Drag-to-Pan + Pan Lock** to lock onto footwork, hand isolations, or a guitar fretboard.
- **Alignment Overlays**: cycle between Center Axis, 3×3 Grid, Floor Target, and Off.
- **Frame-by-Frame Stepping (`[` / `]`)** and **Pose Snapshot PNG** export.

### 2. Dual-Mode Real-Time 4-Fader Practice Mixer
- **Instant Zero-Wait DSP Mode** (for ANY dropped `MP4/WebM/MOV/MP3/WAV/M4A/FLAC`): real Web Audio API routing graph with **Mid-Side Center-Channel Vocal Suppressor (`L − R` phase cancellation)** and **4-Band Linkwitz-Riley / Biquad Crossover** (`Vocals`, `Drums`, `Bass`, `Instruments`).
- **True Multi-Stem Sync Mode**: drop 4 separated WAV/MP3 stems (from local Demucs/UVR or `loopdeck stems`) or click any channel header to replace an individual stem — sample-accurately locked with per-channel vertical hardware faders, live peak meters, **Mute (`1–4`)**, **Solo**, and 5 instant mix presets (`Full Mix`, `Vocal Out`, `Drums+Bass`, `Acappella`, `Inst Focus`).

### 3. Pitch-Preserving Speed Control, Key Transpose & Auto Step-Up Trainer
- Precision speed slider (`0.25×`–`1.50×`) with instant presets (`0.5× · 0.7× · 0.85× · 1.0× · 1.25×`) and **`Pitch Lock` (`preservesPitch = true`)**.
- **Key Transpose (`-6` to `+6` semitones)** for vocalists and instrumentalists.
- **Auto Step-Up Tempo Trainer**: configure Start (`0.70×`) → Target (`1.00×`), Step (`+0.05×`), and Loops per step (`2`) — LoopDeck automatically climbs the speed ladder as you complete each A-B loop!

### 4. Interactive High-DPI Waveform, Colored Sections & Multi-Format Exports
- Real decoded audio peak waveform with beat-grid bar numbers and draggable **`A` / `B`** machined handles.
- **Color-Coded Sections** (`Intro`, `Verse`, `Pre-Chorus`, `Chorus`, `Dance Break`, `Bridge`) saved automatically per track in `localStorage`.
- **Pure-Local Automatic BPM Detector & Full-Stage Visual Count-In (`4 · 3 · 2 · 1`)**: Automatically analyzes loaded songs/videos in browser RAM via energy-onset flux + comb autocorrelation (`60..190 BPM`, confidence badge, 1-click **Auto BPM** & `½×` / `2×` octave correction synced directly to the metronome & beat grid). When Count-In (`C`) is active, a huge high-contrast `4 · 3 · 2 · 1` typographic countdown with expanding beat pulse rings and 4-segment beat progress bar overlays the mirror stage (readable from 3 meters away), tightly locked to the Web Audio woodblock clock and disappearing seamlessly on beat 1.
- **Export Trimmed A-B Practice Loop WAV (with Stems + Speed)**: Renders the exact selected A–B loop section with your live 4-fader stem mix AND current speed/Pitch Lock settings (Hann-windowed OLA time-stretch) directly into a downloadable local 16-bit PCM `.wav` practice track.
- **Practice Session Log & Tempo Mastery Tracker**: Persists practice minutes, completed A–B loops, and highest mastered speed per track & section in `localStorage`, with per-section mastery badges and CSV export.
- **Installable Offline PWA**: Click **Install Offline App** in the header to install LoopDeck locally with a cache-first Service Worker (`sw.js`).
- **Multi-Format Local Exports**: Back up/restore **`.json`** sessions, or export **`.md`** practice cue sheets and **`.csv`** section tables.

### 5. Instant 1-Click Built-in Procedural 4-Stem Demo
Open the [Live Offline Web Studio](https://xixihhhh.github.io/loopdeck/) and press **Space** — LoopDeck synthesizes two real 4-stem musical grooves (`Urban 120` & `Pocket 96`) paired with a 60fps geometric choreography stage so you can test Mirror Flip, 4-fader stem solo/mute, 4-beat count-in, and step-up loops immediately with zero files required.

![LoopDeck Warm Alabaster Light Mode in Simplified Chinese](./docs/assets/studio-alabaster-zh.png)

---

## CLI Usage

LoopDeck also ships as a zero-runtime-dependency Node CLI (`Node >= 20`):

```bash
# 1. Start the offline Web Studio locally (no internet required)
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck serve --port 4173

# 2. Separate any local video or song into 4 WAV stems using local FFmpeg + Demucs
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck stems ./choreography.mp4 --out ./stems --model htdemucs
# Preview exact commands without running:
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck stems ./choreography.mp4 --dry-run

# 3. Generate the built-in 4-stem WAV demo pack locally on disk
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck demo --out ./demo-stems --track urban-120

# 4. Create, export, and bundle portable offline practice sessions (with SHA-256 manifest)
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session init ./choreography.mp4 --bpm 120 --out session.json
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session export ./session.json --format md --out cuesheet.md
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session export ./session.json --format csv --out sections.csv
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session bundle ./session.json --out ./practice-pack

# 5. Check local Node / FFmpeg / Demucs environment
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck doctor
```

---

## Beat grid and hands-free practice

In **Loop**, choose **4-beat** or **8-count**. Seek to a downbeat, press **Set downbeat here**, then adjust by 10 ms at a time. **Snap A/B to beat** works with the handles and the A/B buttons. Counts use the original track clock at any zoom or playback rate. Settings travel with your session. Disable the grid to turn snapping off.

Open **Pedals & page turners** below the waveform. Select a key binding and press the new key on your keyboard or paired Bluetooth page turner. For MIDI, choose **Connect MIDI**, grant access, select **Learn** and press a CC or Note-On pedal. Bindings stay on this device. **Reset bindings** restores the defaults. Keyboard controls also work in browsers without Web MIDI. Advancing past B with **Next bar** releases the loop.

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Space` | Play / Pause (runs 4-beat pre-roll count-in when enabled) |
| `M` | Toggle Horizontal Dance Mirror Flip (`L ⇄ R`) |
| `W` | Toggle Local Side-by-Side Webcam Mirror Compare |
| `A` / `B` | Set Loop Point A / Point B at playhead |
| `L` / `X` | Toggle A-B Loop / Clear A-B Loop |
| `R` | Jump playhead back to Point A |
| `[` / `]` | Step backward / forward by 1 video frame |
| `←` / `→` | Seek `-2s` / `+2s` |
| `1` `2` `3` `4` | Mute / Unmute `Vocals`, `Drums`, `Bass`, `Instruments` |
| `T` | Tap Tempo BPM detector |
| `-` / `=` | Slow down / speed up by 5 percentage points |
| `PageDown` | Next bar |
| `K` / `C` | Toggle Metronome Click / 4-Beat Count-In |
| `S` | Add Color-Coded Section bookmark |
| `?` | Open Keyboard Shortcuts modal |

---

## Local-First Privacy

LoopDeck contains **zero analytics, zero telemetry, and zero upload endpoints**. Every dropped video, audio track, stem file, and rendered WAV mixdown is processed strictly inside your local browser memory or your own local shell.

## Development

```bash
npm install
npm run dev        # Vite dev server
npm run typecheck  # Strict TypeScript check (Web Studio + CLI)
npm run build      # Builds static studio into docs/ and CLI into dist/cli.js
npm test           # Runs 66 Vitest unit & CLI integration tests
```

## License

[MIT](./LICENSE) © 2026 xixihhhh
