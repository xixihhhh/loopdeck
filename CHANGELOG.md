# Changelog

All notable changes to **LoopDeck (扒练台)** are documented in this file.

## [Unreleased]

### Fixed
- **Offline PWA White-Screen Fix (`docs/sw.js`)**: Automatically generate `docs/sw.js` during `npm run build:web` (`scripts/postbuild-pwa.mjs`) so every Vite-hashed `./studio-assets/index-*.js` and `./studio-assets/index-*.css` bundle is precached on install.
- **Navigation-Only HTML Fallback (`docs/sw.js`)**: Restricted `./index.html` offline fallback strictly to `request.mode === 'navigate'`; missing non-navigation assets offline now return a clean `503 Service Unavailable` response instead of HTML.

### Added
- **In-App WebView Guard Banner**: Detects WeChat, Xiaohongshu (`xhs`), QQ, Weibo, and Lark in-app browsers (or `?webview=1`) and displays a dismissible bilingual Obsidian/Alabaster top bar with a 1-click Copy Link action.
- **Global `Ctrl+V / Cmd+V` Media File Paste**: Paste local audio/video files, 4-stem batches, or `.json` practice sessions directly into the deck (ignored while editing `<input>`/`<textarea>`/`<select>` fields).
- **iPhone Safe-Area & PWA File Handlers**: Added `viewport-fit=cover`, declared `file_handlers` (`video/*`, `audio/*`, `.mp4`, `.mov`, `.webm`, `.mp3`, `.wav`, `.m4a`, `.flac`, `.ogg`) in `manifest.webmanifest`, and wired `window.launchQueue.setConsumer(...)`.
- **Security & Repo Hygiene**: Upgraded `vitest` to `^5.1.2` (`0` high/critical vulnerabilities in `npm audit`), added `.github/workflows/security.yml`, enabled GitHub Vulnerability Alerts & Automated Security Fixes, and added branded `docs/404.html`.

## [0.3.0] - 2026-12-26

### Added
- Interactive **Live Zero-Upload Privacy Audit** popover powered by `PerformanceObserver` (`Uploaded Bytes: 0 B · External Requests: 0`) with Airplane Mode verification tip.
- Dropzone **Video Format & Local Prep Tip** popover covering iPhone `.MOV` (HEVC→H.264 `ffmpeg` tip), Bilibili/YouTube local MP4/WAV workflow, and 1-click copyable Demucs 4-stem CLI command.
- Automatic browser language detection (`URL ?lang > localStorage > navigator.language`).
- Touch-safe `390×844` mobile layout with 4-tab bottom navigation (`Stage / Mixer / Tempo / Loop`) and zero horizontal overflow.

## [0.2.0] - 2026-12-26

### Added
- Installable Offline PWA (`manifest.webmanifest`, `sw.js`, 192/512 PNG icons, Install Offline App control).
- Local **Side-by-Side Webcam Mirror Compare (`W`)** via `getUserMedia` with zero cloud upload and permission/no-camera fallbacks.
- **Export Trimmed A-B Practice Loop WAV** applying live 4-fader stem mix and speed/Pitch Lock OLA time-stretching directly in RAM.
- **Practice Session Log & Tempo Mastery Tracker** persisted in `localStorage` with per-section mastery badges and CSV export.

## [0.1.0] - 2026-12-26

### Added
- Initial **LoopDeck** release: 60fps Dance Mirror (`M`, `1.0×–3.0×` zoom, pan lock, alignment grids, frame stepping `[`/`]`, PNG snapshot).
- Dual-mode 4-Fader Stem Sync & Zero-Wait Mid-Side DSP practice mixer with presets, Mute (`1–4`), and Solo.
- Pitch-preserving speed trainer (`0.25×–1.50×`), key transpose (`-6..+6` semitones), Auto Step-Up Tempo Ramp, 4-beat count-in metronome (`C`/`K`/`T`), High-DPI waveform, color-coded section bookmarks, and zero-dependency Node CLI.
