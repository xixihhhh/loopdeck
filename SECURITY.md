# Security Policy

## Local-First Privacy Architecture

LoopDeck is designed from the ground up to run **100% locally**:

- All dropped video (`MP4/WebM/MOV`), audio (`MP3/WAV/M4A/FLAC`), and separated stem files remain strictly in browser RAM via `URL.createObjectURL` and the Web Audio API.
- LoopDeck makes **zero network requests** to external APIs, cloud storage, telemetry endpoints, or analytics services.
- Practice sessions, bookmarks, and preferences are stored only in local browser `localStorage` or user-initiated file downloads.
- The `loopdeck` CLI invokes external tools (`ffmpeg`, `demucs`) exclusively via argv arrays (`spawnSync` with no shell interpolation) and enforces strict root containment on the static local server (`loopdeck serve`).

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `0.1.x` | Yes       |

## Reporting a Vulnerability

If you discover a security vulnerability (such as path traversal in `loopdeck serve`, command injection in CLI helpers, or XSS in session imports), please **do not** open a public issue.

Instead, report it privately via GitHub Security Advisories (`Security → Advisories → Report a vulnerability`) on `xixihhhh/loopdeck`. Please include:

- Reproduction steps or a minimal proof of concept
- Affected version and operating system / browser
- Potential impact assessment

We aim to acknowledge reports within 48 hours and publish a patched release promptly.
