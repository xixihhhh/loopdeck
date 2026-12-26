# Contributing to LoopDeck

Thanks for helping make **LoopDeck (扒练台)** the best local-first practice deck for dancers, choreographers, singers, and musicians.

## Development Setup

Requirements: **Node.js >= 20** and **npm**.

```bash
git clone https://github.com/xixihhhh/loopdeck.git
cd loopdeck
npm install
npm run dev        # Start live dev studio at http://localhost:4173
```

## Verification Before Opening a PR

Run the full check suite locally:

```bash
npm run typecheck  # Strict TypeScript check for Web Studio + CLI
npm run build      # Builds offline web studio into docs/ and CLI into dist/cli.js
npm test           # Runs Vitest suite
```

## Architecture Overview

- `src/engine/` — Pure, deterministic practice engines (A-B loop, auto step-up tempo, tap-tempo & beat grid, 4-fader solo/mute & Mid-Side DSP math, section serialization, video stage kinematics, procedural 4-stem synthesizer & WAV encoder).
- `src/ui/` — High-DPI Canvas renderers (waveform, beat grid, draggable A/B flags).
- `src/i18n/` — Complete bilingual English & Simplified Chinese (`en` / `zh`) strings.
- `src/cli/` & `src/cli.ts` — Zero-dependency Node CLI (`serve`, `stems`, `session`, `demo`, `doctor`).
- `tests/` — Vitest unit and filesystem integration tests.

## Pull Request Guidelines

- Keep PRs focused and include unit tests for any engine or CLI changes.
- Preserve strict zero-upload, local-first privacy guarantees (no third-party analytics or remote media uploads).
- Keep both English (`en`) and Simplified Chinese (`zh`) translations in sync in `src/i18n/translations.ts`.
- Follow the Teenage Engineering OP-XY × Pioneer Studio Deck hardware aesthetic: Studio Obsidian (`#09090B`) / Warm Alabaster (`#F7F6F2`), Cue Signal Orange (`#F97316`), Emerald (`#22C55E`), and Vermilion (`#EF4444`).
