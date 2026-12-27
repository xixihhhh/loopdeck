import type { ABLoopState, SectionBookmark, ThemeMode } from '../engine/types.js';
import type { BeatGridMarker } from '../engine/metronome.js';
import { SECTION_COLORS, formatTimecode } from '../engine/sections.js';

export interface WaveformRenderOptions {
  width: number;
  height: number;
  dpr: number;
  peaks: Float32Array;
  durationSec: number;
  currentTimeSec: number;
  loop: ABLoopState;
  sections: readonly SectionBookmark[];
  beats: readonly BeatGridMarker[];
  zoom: number;
  scrollOffsetSec: number;
  hoverTimeSec: number | null;
  draggingHandle: 'A' | 'B' | 'scrub' | null;
  theme: ThemeMode;
}

export interface WaveformViewWindow {
  viewStartSec: number;
  viewDurationSec: number;
}

export function getWaveformViewWindow(
  durationSec: number,
  zoom: number,
  scrollOffsetSec: number
): WaveformViewWindow {
  const safeDur = Math.max(0.1, durationSec);
  const safeZoom = Math.max(1, Math.min(8, zoom));
  const viewDurationSec = safeDur / safeZoom;
  const maxStart = Math.max(0, safeDur - viewDurationSec);
  const viewStartSec = Math.max(0, Math.min(maxStart, scrollOffsetSec));
  return { viewStartSec, viewDurationSec };
}

export function timeToCanvasX(
  timeSec: number,
  width: number,
  view: WaveformViewWindow
): number {
  return ((timeSec - view.viewStartSec) / view.viewDurationSec) * width;
}

export function canvasXToTime(
  x: number,
  width: number,
  view: WaveformViewWindow,
  durationSec: number
): number {
  if (width <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, x / width));
  const t = view.viewStartSec + ratio * view.viewDurationSec;
  return Math.max(0, Math.min(durationSec, t));
}

export function renderWaveformCanvas(
  ctx: CanvasRenderingContext2D,
  opts: WaveformRenderOptions
): void {
  const { width, height, dpr, peaks, durationSec, currentTimeSec, loop, sections, beats } = opts;
  const isDark = opts.theme === 'obsidian';
  const view = getWaveformViewWindow(durationSec, opts.zoom, opts.scrollOffsetSec);

  const ribbonH = 22;
  const waveTop = ribbonH + 6;
  const waveBottom = height - (beats.length ? 25 : 10);
  const waveH = Math.max(20, waveBottom - waveTop);
  const waveMid = waveTop + waveH / 2;

  ctx.save();
  ctx.scale(dpr, dpr);

  // Recessed waveform bed
  ctx.fillStyle = isDark ? '#0D0D10' : '#EEECE6';
  ctx.fillRect(0, 0, width, height);

  // Top section ribbon bed
  ctx.fillStyle = isDark ? '#121216' : '#E7E4DC';
  ctx.fillRect(0, 0, width, ribbonH);

  // Draw color-coded section blocks
  for (const sec of sections) {
    const x1 = Math.max(0, timeToCanvasX(sec.startSec, width, view));
    const x2 = Math.min(width, timeToCanvasX(sec.endSec, width, view));
    if (x2 <= x1 + 1) continue;
    const color = SECTION_COLORS[sec.kind];

    // Subtle section wash in waveform area
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = isDark ? 0.065 : 0.08;
    ctx.fillRect(x1, ribbonH, x2 - x1, height - ribbonH);
    ctx.restore();

    // Crisp section ribbon bar
    ctx.fillStyle = isDark ? '#19191F' : '#FFFFFF';
    ctx.fillRect(x1 + 0.5, 1, Math.max(1, x2 - x1 - 1), ribbonH - 2);

    ctx.fillStyle = color;
    ctx.fillRect(x1 + 0.5, 1, Math.max(1, x2 - x1 - 1), 3);

    // Section divider hairline
    ctx.strokeStyle = isDark ? '#26262C' : '#D5D0C6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, 0);
    ctx.lineTo(x1, height);
    ctx.stroke();

    // Label text if room permits
    const availW = x2 - x1 - 10;
    if (availW >= 28) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x1 + 4, 0, availW, ribbonH);
      ctx.clip();
      ctx.fillStyle = isDark ? '#E4E4E7' : '#18181B';
      ctx.font = '600 10.5px "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(sec.label, x1 + 7, ribbonH / 2 + 1.5);
      ctx.restore();
    }
  }

  // Ribbon bottom separator
  ctx.strokeStyle = isDark ? '#222226' : '#D4D0C7';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, ribbonH);
  ctx.lineTo(width, ribbonH);
  ctx.stroke();

  // Center zero line
  ctx.strokeStyle = isDark ? '#1D1D22' : '#DCD7CD';
  ctx.beginPath();
  ctx.moveTo(0, waveMid);
  ctx.lineTo(width, waveMid);
  ctx.stroke();

  // Highlight A-B loop region behind waveform bars
  const hasLoopSpan = loop.pointA !== null && loop.pointB !== null;
  let loopX1 = -1;
  let loopX2 = -1;
  if (hasLoopSpan && loop.pointA !== null && loop.pointB !== null) {
    loopX1 = timeToCanvasX(loop.pointA, width, view);
    loopX2 = timeToCanvasX(loop.pointB, width, view);
    const rx1 = Math.max(0, loopX1);
    const rx2 = Math.min(width, loopX2);
    if (rx2 > rx1) {
      ctx.fillStyle = loop.enabled
        ? isDark
          ? 'rgba(249, 115, 22, 0.14)'
          : 'rgba(249, 115, 22, 0.15)'
        : isDark
          ? 'rgba(249, 115, 22, 0.05)'
          : 'rgba(249, 115, 22, 0.06)';
      ctx.fillRect(rx1, ribbonH, rx2 - rx1, height - ribbonH);
    }
  }

  // Waveform peak bars
  const barStep = 3;
  const barWidth = 2;
  const totalBuckets = peaks.length;
  const halfMax = waveH * 0.44;

  for (let px = 0; px < width; px += barStep) {
    const t = canvasXToTime(px, width, view, durationSec);
    const bucketIdx = Math.min(
      totalBuckets - 1,
      Math.max(0, Math.floor((t / Math.max(0.01, durationSec)) * totalBuckets))
    );
    const amp = peaks[bucketIdx] ?? 0;
    const barH = Math.max(2, amp * halfMax);

    const insideLoop =
      hasLoopSpan &&
      loop.enabled &&
      loop.pointA !== null &&
      loop.pointB !== null &&
      t >= loop.pointA &&
      t <= loop.pointB;
    const isPastPlayhead = t <= currentTimeSec;

    if (insideLoop) {
      ctx.fillStyle = isPastPlayhead ? '#F97316' : isDark ? '#C25A14' : '#EA6B14';
    } else if (isPastPlayhead) {
      ctx.fillStyle = isDark ? '#A1A1AA' : '#52525B';
    } else {
      ctx.fillStyle = isDark ? '#3F3F46' : '#B5B0A5';
    }

    ctx.fillRect(px, waveMid - barH, barWidth, barH * 2);
  }

  // Draw over the peaks so the downbeat remains visible in the selected loop.
  ctx.font = '600 10px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  let labelEnd = -Infinity;
  const spacing = beats.length > 1 ? (beats[1].timeSec - beats[0].timeSec) * width / view.viewDurationSec : width;
  for (const beat of beats) {
    if (!beat.isDownbeat && spacing < 3) continue;
    const x = timeToCanvasX(beat.timeSec, width, view);
    const bx = (Math.floor(x * dpr) + 0.5) / dpr;
    ctx.strokeStyle = beat.isDownbeat
      ? (isDark ? '#FB923C' : '#C2410C')
      : (isDark ? 'rgba(244,244,245,0.26)' : 'rgba(20,20,22,0.23)');
    ctx.lineWidth = beat.isDownbeat ? 1.5 : 1 / dpr;
    ctx.beginPath();
    ctx.moveTo(bx, ribbonH);
    ctx.lineTo(bx, height - 3);
    ctx.stroke();

    // At low zoom keep the bar numbers legible, then reveal all counts as space allows.
    if (beat.isDownbeat && bx >= labelEnd) {
      ctx.fillStyle = isDark ? '#FDBA74' : '#9A3412';
      const bar = `#${beat.bar}`;
      if (bx + ctx.measureText(bar).width + 3 < width) ctx.fillText(bar, bx + 3, height - 13);
      labelEnd = bx + ctx.measureText(bar).width + 6;
    }
    if (spacing < 9) continue;
    const label = String(beat.beat);
    const labelWidth = ctx.measureText(label).width + 3;
    if (bx + labelWidth > width) continue;
    ctx.fillStyle = beat.isDownbeat
      ? (isDark ? '#FDBA74' : '#9A3412')
      : (isDark ? '#D4D4D8' : '#52525B');
    ctx.fillText(label, bx + 3, height - 2);
  }

  // Draw draggable A and B machined hardware flags
  const drawFlag = (timeSec: number, tag: 'A' | 'B', active: boolean) => {
    const fx = timeToCanvasX(timeSec, width, view);
    if (fx < -16 || fx > width + 16) return;

    const color = active ? '#F97316' : isDark ? '#71717A' : '#8C887F';
    ctx.strokeStyle = color;
    ctx.lineWidth = opts.draggingHandle === tag ? 2.5 : 1.75;
    ctx.beginPath();
    ctx.moveTo(fx, ribbonH);
    ctx.lineTo(fx, height);
    ctx.stroke();

    // Machined handle tab
    const tabW = 18;
    const tabH = 17;
    const tabX = tag === 'A' ? fx : fx - tabW;
    const tabY = ribbonH + 2;

    ctx.fillStyle = color;
    ctx.fillRect(tabX, tabY, tabW, tabH);

    ctx.fillStyle = '#09090B';
    ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, tabX + tabW / 2, tabY + tabH / 2 + 0.5);
  };

  if (loop.pointA !== null) drawFlag(loop.pointA, 'A', loop.enabled || loop.pointB === null);
  if (loop.pointB !== null) drawFlag(loop.pointB, 'B', loop.enabled);

  // Hover scrub ghost line + timecode chip
  if (opts.hoverTimeSec !== null) {
    const hx = timeToCanvasX(opts.hoverTimeSec, width, view);
    if (hx >= 0 && hx <= width) {
      ctx.strokeStyle = isDark ? 'rgba(244,244,245,0.28)' : 'rgba(20,20,22,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(hx, ribbonH);
      ctx.lineTo(hx, height);
      ctx.stroke();
      ctx.setLineDash([]);

      const label = formatTimecode(opts.hoverTimeSec);
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      const lw = ctx.measureText(label).width + 10;
      const lx = Math.max(4, Math.min(width - lw - 4, hx - lw / 2));
      ctx.fillStyle = isDark ? '#18181C' : '#FFFFFF';
      ctx.strokeStyle = isDark ? '#32323A' : '#D4D0C7';
      ctx.fillRect(lx, height - 20, lw, 16);
      ctx.strokeRect(lx, height - 20, lw, 16);
      ctx.fillStyle = isDark ? '#F4F4F5' : '#141416';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + lw / 2, height - 11.5);
    }
  }

  // Active playhead needle (crisp bright signal bar)
  const playX = timeToCanvasX(currentTimeSec, width, view);
  if (playX >= 0 && playX <= width) {
    ctx.strokeStyle = isDark ? '#F4F4F5' : '#141416';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, ribbonH);
    ctx.lineTo(playX, height);
    ctx.stroke();

    // Orange playhead diamond crown
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(playX, ribbonH + 6);
    ctx.lineTo(playX - 5, ribbonH);
    ctx.lineTo(playX + 5, ribbonH);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
