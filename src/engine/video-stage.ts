import type { BeatPosition, Locale, SectionBookmark, ThemeMode, VideoStageTransform } from './types.js';
import { clampVideoTransform } from './video-stage-math.js';
import { SECTION_COLORS } from './sections.js';

export * from './video-stage-math.js';

export interface VideoStageRenderOptions {
  width: number;
  height: number;
  dpr: number;
  videoElement: HTMLVideoElement | null;
  hasVideoFrame: boolean;
  transform: VideoStageTransform;
  currentTimeSec: number;
  durationSec: number;
  beatPos: BeatPosition;
  isPlaying: boolean;
  activeSection: SectionBookmark | null;
  countInBeat: number | null;
  countInProgress?: number;
  countInTotal?: number;
  theme: ThemeMode;
  locale: Locale;
  meterLevel: number;
}

/**
 * Renders the 60fps Dance Mirror & Region Zoom/Pan Stage onto a high-DPI Canvas.
 * Supports both live HTMLVideoElement frames AND the procedural geometric Choreography Stage
 * with directional footwork arrows so Mirror Flip (M) is immediately obvious!
 */
export function renderVideoStageFrame(
  ctx: CanvasRenderingContext2D,
  opts: VideoStageRenderOptions
): void {
  const { width, height, dpr } = opts;
  const safeTransform = clampVideoTransform(opts.transform);
  const isDark = opts.theme === 'obsidian';

  ctx.save();
  ctx.scale(dpr, dpr);

  // Base studio backdrop
  ctx.fillStyle = isDark ? '#0B0B0E' : '#ECEAE3';
  ctx.fillRect(0, 0, width, height);

  // Apply zoom, pan, and horizontal mirror flip inside stage content group
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(safeTransform.zoom, safeTransform.zoom);
  ctx.translate(safeTransform.panX * width, safeTransform.panY * height);
  if (safeTransform.mirrored) {
    ctx.scale(-1, 1);
  }
  ctx.translate(-width / 2, -height / 2);

  if (opts.videoElement && opts.hasVideoFrame && opts.videoElement.videoWidth > 0) {
    const vw = opts.videoElement.videoWidth;
    const vh = opts.videoElement.videoHeight;
    const scale = Math.min(width / vw, height / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (width - dw) / 2;
    const dy = (height - dh) / 2;
    ctx.drawImage(opts.videoElement, dx, dy, dw, dh);
  } else {
    drawChoreographyStage(ctx, width, height, opts, isDark);
  }

  ctx.restore();

  // Un-mirrored Alignment Grid Overlay
  drawGridOverlay(ctx, width, height, safeTransform.grid, isDark);

  // Un-mirrored hardware telemetry corners
  drawStageHud(ctx, width, height, opts, safeTransform, isDark);

  // Big crisp 4-3-2-1 Pre-Roll Count-In Overlay (for standalone canvas rendering / snapshots)
  if (opts.countInBeat !== null && opts.countInBeat > 0) {
    drawCountInOverlay(
      ctx,
      width,
      height,
      opts.countInBeat,
      opts.countInProgress ?? 0,
      opts.countInTotal ?? 4,
      opts.locale,
      isDark
    );
  }

  ctx.restore();
}

function drawChoreographyStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: VideoStageRenderOptions,
  isDark: boolean
): void {
  const { beatPos, activeSection } = opts;
  const totalBeat = beatPos.totalBeat + beatPos.beatProgress;
  const beatPulse = Math.pow(1 - beatPos.beatProgress, 2.4);
  const accentColor = activeSection ? SECTION_COLORS[activeSection.kind] : '#F97316';

  // Studio cyclorama backdrop subtle technical dot grid
  ctx.fillStyle = isDark ? '#18181D' : '#D9D5CC';
  const dotStep = 28;
  for (let x = dotStep; x < w; x += dotStep) {
    for (let y = dotStep; y < h * 0.72; y += dotStep) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // Perspective Dance Studio Floor
  const horizonY = h * 0.72;
  ctx.fillStyle = isDark ? '#0F0F13' : '#E3E0D7';
  ctx.fillRect(0, horizonY, w, h - horizonY);

  ctx.strokeStyle = isDark ? '#23232A' : '#CCC7BC';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(w, horizonY);
  ctx.stroke();

  // Floor perspective lines
  const vpX = w * 0.5;
  for (let i = -5; i <= 5; i += 1) {
    ctx.beginPath();
    ctx.moveTo(vpX + i * (w * 0.055), horizonY);
    ctx.lineTo(vpX + i * (w * 0.16), h);
    ctx.stroke();
  }
  for (let r = 1; r <= 3; r += 1) {
    const ry = horizonY + Math.pow(r / 3, 1.45) * (h - horizonY);
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }

  // Beat pulse halo on floor center
  const floorCx = w * 0.5;
  const floorCy = horizonY + (h - horizonY) * 0.34;
  ctx.save();
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.25 + beatPulse * 0.45;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(
    floorCx,
    floorCy,
    66 + beatPulse * 20,
    18 + beatPulse * 6,
    0,
    0,
    Math.PI * 2
  );
  ctx.stroke();
  ctx.restore();

  // Compute 8-count procedural choreography kinematics (asymmetric so Mirror Flip is unmistakable!)
  const phrase8 = totalBeat % 8;
  const stepPhase = Math.sin((phrase8 / 8) * Math.PI * 2);
  const grooveBounce = Math.abs(Math.sin(totalBeat * Math.PI)) * 10;
  const isRightLead = phrase8 < 4;

  // Dancer anchor (intentionally offset along choreography travel vector)
  const travelX = stepPhase * (w * 0.11) + (isRightLead ? 18 : -14);
  const bodyX = floorCx + travelX;
  const hipY = horizonY - 46 + grooveBounce;
  const shoulderY = hipY - 58;
  const headY = shoulderY - 26;
  const shoulderTilt = (isRightLead ? -9 : 11) * Math.sin(totalBeat * Math.PI * 0.5);

  const lShoulder = { x: bodyX - 24, y: shoulderY - shoulderTilt * 0.4 };
  const rShoulder = { x: bodyX + 24, y: shoulderY + shoulderTilt * 0.4 };
  const lHip = { x: bodyX - 14, y: hipY };
  const rHip = { x: bodyX + 14, y: hipY };

  // Asymmetric arm choreography (Right arm raised high on counts 1-4, Left arm extended on 5-8)
  const armWave = Math.sin(totalBeat * Math.PI * 0.5);
  const rElbow = {
    x: rShoulder.x + (isRightLead ? 36 : 20),
    y: rShoulder.y + (isRightLead ? -24 + armWave * 14 : 18),
  };
  const rHand = {
    x: rElbow.x + (isRightLead ? 30 : 22),
    y: rElbow.y + (isRightLead ? -28 : -8),
  };

  const lElbow = {
    x: lShoulder.x - (isRightLead ? 22 : 36),
    y: lShoulder.y + (isRightLead ? 22 : -18 - armWave * 12),
  };
  const lHand = {
    x: lElbow.x - (isRightLead ? 10 : 32),
    y: lElbow.y + (isRightLead ? 14 : -22),
  };

  // Asymmetric footwork
  const rFoot = {
    x: rHip.x + (isRightLead ? 32 : 12),
    y: floorCy + (isRightLead ? 4 : -2),
  };
  const rKnee = {
    x: (rHip.x + rFoot.x) / 2 + 12,
    y: (rHip.y + rFoot.y) / 2 + grooveBounce * 0.5,
  };
  const lFoot = {
    x: lHip.x - (isRightLead ? 16 : 34),
    y: floorCy - 4,
  };
  const lKnee = {
    x: (lHip.x + lFoot.x) / 2 - 10,
    y: (lHip.y + lFoot.y) / 2 + grooveBounce * 0.4,
  };

  // Directional choreography arrow on floor (flips visibly when Mirror is toggled!)
  const arrowDir = isRightLead ? 1 : -1;
  const arrowStartX = floorCx - arrowDir * 115;
  const arrowEndX = floorCx + arrowDir * 115;
  const arrowY = floorCy + 34;

  ctx.save();
  ctx.strokeStyle = '#F97316';
  ctx.fillStyle = '#F97316';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(arrowStartX, arrowY);
  ctx.lineTo(arrowEndX, arrowY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(arrowEndX, arrowY);
  ctx.lineTo(arrowEndX - arrowDir * 12, arrowY - 6);
  ctx.lineTo(arrowEndX - arrowDir * 12, arrowY + 6);
  ctx.closePath();
  ctx.fill();

  // Cue badge above active leading hand
  const cueHand = isRightLead ? rHand : lHand;
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.arc(cueHand.x, cueHand.y, 7 + beatPulse * 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Draw articulated minimalist hardware-spec dancer rig
  const boneInk = isDark ? '#E4E4E7' : '#18181B';
  const secondaryBone = isDark ? '#71717A' : '#52525B';

  const drawLimb = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    color: string,
    lw: number
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };

  // Torso frame
  ctx.strokeStyle = boneInk;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lShoulder.x, lShoulder.y);
  ctx.lineTo(rShoulder.x, rShoulder.y);
  ctx.lineTo(rHip.x, rHip.y);
  ctx.lineTo(lHip.x, lHip.y);
  ctx.closePath();
  ctx.stroke();

  // Spine center line
  drawLimb(
    { x: bodyX, y: shoulderY },
    { x: bodyX, y: hipY },
    '#F97316',
    2
  );

  // Legs
  drawLimb(lHip, lKnee, secondaryBone, 3.5);
  drawLimb(lKnee, lFoot, secondaryBone, 3.5);
  drawLimb(rHip, rKnee, isRightLead ? '#F97316' : boneInk, 4);
  drawLimb(rKnee, rFoot, isRightLead ? '#F97316' : boneInk, 4);

  // Arms
  drawLimb(lShoulder, lElbow, isRightLead ? boneInk : '#F97316', 3.5);
  drawLimb(lElbow, lHand, isRightLead ? boneInk : '#F97316', 3.5);
  drawLimb(rShoulder, rElbow, isRightLead ? '#F97316' : boneInk, 3.5);
  drawLimb(rElbow, rHand, isRightLead ? '#F97316' : boneInk, 3.5);

  // Head
  ctx.fillStyle = isDark ? '#111114' : '#F7F6F2';
  ctx.strokeStyle = boneInk;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(bodyX, headY, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Facing nose tick (directional asymmetry)
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.arc(bodyX + (isRightLead ? 6 : -6), headY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Joint dots
  const joints = [lShoulder, rShoulder, lElbow, rElbow, lHip, rHip, lKnee, rKnee, lFoot, rFoot];
  ctx.fillStyle = isDark ? '#F4F4F5' : '#141416';
  for (const pt of joints) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mode: VideoStageTransform['grid'],
  isDark: boolean
): void {
  if (mode === 'off') return;

  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(249, 115, 22, 0.34)' : 'rgba(249, 115, 22, 0.44)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);

  if (mode === 'axis' || mode === 'floor') {
    // Vertical body alignment center axis
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    // Horizontal shoulder & floor guides
    ctx.strokeStyle = isDark ? 'rgba(244, 244, 245, 0.14)' : 'rgba(20, 20, 22, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.36);
    ctx.lineTo(w, h * 0.36);
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();
  }

  if (mode === 'thirds') {
    ctx.strokeStyle = isDark ? 'rgba(244, 244, 245, 0.2)' : 'rgba(20, 20, 22, 0.2)';
    for (let i = 1; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo((w * i) / 3, 0);
      ctx.lineTo((w * i) / 3, h);
      ctx.moveTo(0, (h * i) / 3);
      ctx.lineTo(w, (h * i) / 3);
      ctx.stroke();
    }
  }

  if (mode === 'floor') {
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.5, 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawStageHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: VideoStageRenderOptions,
  transform: VideoStageTransform,
  isDark: boolean
): void {
  const pillBg = isDark ? 'rgba(17, 17, 20, 0.84)' : 'rgba(255, 255, 255, 0.88)';
  const pillBorder = isDark ? '#27272D' : '#D4D0C7';
  const textMain = isDark ? '#F4F4F5' : '#141416';

  // Top-left Mirror / Zoom status chip
  const mirrorText = transform.mirrored
    ? opts.locale === 'zh'
      ? '镜像已开启  L ⇄ R'
      : 'MIRROR ON  L ⇄ R'
    : opts.locale === 'zh'
      ? '原始视角  L → R'
      : 'ORIGINAL  L → R';

  ctx.save();
  ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
  const mirrorW = ctx.measureText(mirrorText).width + 26;

  ctx.fillStyle = pillBg;
  ctx.strokeStyle = transform.mirrored ? '#F97316' : pillBorder;
  ctx.lineWidth = 1;
  roundRect(ctx, 14, 12, mirrorW, 24, 5);
  ctx.fill();
  ctx.stroke();

  // Status LED dot
  ctx.fillStyle = transform.mirrored ? '#F97316' : '#71717A';
  ctx.beginPath();
  ctx.arc(24, 24, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = textMain;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(mirrorText, 33, 24.5);

  // Zoom / Pan chip if zoomed
  if (transform.zoom > 1.01) {
    const zoomText = `${transform.zoom.toFixed(2)}×${transform.panLocked ? ' LOCKED' : ''}`;
    const zW = ctx.measureText(zoomText).width + 16;
    ctx.fillStyle = pillBg;
    ctx.strokeStyle = pillBorder;
    roundRect(ctx, 14 + mirrorW + 8, 12, zW, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F97316';
    ctx.fillText(zoomText, 22 + mirrorW + 8, 24.5);
  }

  // Top-right Active Section & 8-Count Beat readout
  const count8 = (opts.beatPos.totalBeat % 8) + 1;
  const secLabel = opts.activeSection
    ? `${opts.activeSection.label.toUpperCase()}  ·  COUNT ${count8}/8`
    : `BAR ${String(opts.beatPos.bar).padStart(2, '0')}  ·  COUNT ${count8}/8`;
  const rightW = ctx.measureText(secLabel).width + 24;
  ctx.fillStyle = pillBg;
  ctx.strokeStyle = pillBorder;
  roundRect(ctx, w - rightW - 14, 12, rightW, 24, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = opts.activeSection ? SECTION_COLORS[opts.activeSection.kind] : '#F97316';
  ctx.beginPath();
  ctx.arc(w - rightW - 4, 24, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = textMain;
  ctx.textAlign = 'right';
  ctx.fillText(secLabel, w - 22, 24.5);

  // Un-mirrored legible Stage L / Stage R markers that swap sides accurately when Mirror is toggled
  const horizonY = h * 0.72;
  ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = isDark ? '#71717A' : '#6B6760';
  ctx.textBaseline = 'alphabetic';
  const leftLabel = transform.mirrored
    ? opts.locale === 'zh'
      ? '◀ 舞台右（镜像）'
      : '◀ STAGE R (MIRROR)'
    : opts.locale === 'zh'
      ? '◀ 舞台左'
      : '◀ STAGE L';
  const rightLabel = transform.mirrored
    ? opts.locale === 'zh'
      ? '舞台左（镜像）▶'
      : 'STAGE L (MIRROR) ▶'
    : opts.locale === 'zh'
      ? '舞台右 ▶'
      : 'STAGE R ▶';
  ctx.textAlign = 'left';
  ctx.fillText(leftLabel, 18, horizonY - 10);
  ctx.textAlign = 'right';
  ctx.fillText(rightLabel, w - 18, horizonY - 10);

  // Subtle un-mirrored mini audio spectrum to the left of the 4 beat dots (zero overlap!)
  const totalBeat = opts.beatPos.totalBeat + opts.beatPos.beatProgress;
  const beatPulse = Math.pow(1 - opts.beatPos.beatProgress, 2.4);
  const amp = Math.max(0.2, opts.meterLevel, beatPulse * 0.72);
  const dotSpacing = 14;
  const baseX = w - 18 - dotSpacing * 3;
  const baseY = h - 18;
  const specCount = 10;
  const specStartX = baseX - 24 - specCount * 7;
  for (let i = 0; i < specCount; i += 1) {
    const ratio = Math.abs(Math.sin(totalBeat * 1.45 + i * 0.62)) * amp;
    const bh = 4 + ratio * 22;
    ctx.fillStyle = i % 3 === 0 ? '#F97316' : isDark ? '#32323A' : '#BEB9AE';
    ctx.fillRect(specStartX + i * 7, baseY + 5 - bh, 4, bh);
  }

  // Bottom-right 4-beat LED dots
  for (let b = 1; b <= 4; b += 1) {
    const active = opts.beatPos.beat === b;
    ctx.fillStyle = active
      ? b === 1
        ? '#EF4444'
        : '#F97316'
      : isDark
        ? '#27272E'
        : '#C9C4B8';
    ctx.beginPath();
    ctx.arc(baseX + (b - 1) * dotSpacing, baseY, active ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCountInOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  countdownNumber: number,
  beatProgress: number,
  totalBeats: number,
  locale: Locale,
  isDark: boolean
): void {
  const progress = Math.max(0, Math.min(1, beatProgress));
  const isFinalBeat = countdownNumber === 1;
  const accent = isFinalBeat ? '#EF4444' : '#F97316';
  const minDim = Math.min(w, h);
  const cx = w / 2;
  const cy = h / 2 - 14;
  const baseRadius = Math.max(66, Math.min(118, minDim * 0.28));

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(9, 9, 11, 0.78)' : 'rgba(247, 246, 242, 0.84)';
  ctx.fillRect(0, 0, w, h);

  // Expanding beat pulse ring
  const pulseRadius = baseRadius + progress * baseRadius * 0.65;
  ctx.strokeStyle = accent;
  ctx.globalAlpha = Math.max(0, (1 - progress) * 0.82);
  ctx.lineWidth = Math.max(2, 5 * (1 - progress));
  ctx.beginPath();
  ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // High-contrast core badge ring
  ctx.fillStyle = isDark ? 'rgba(17, 17, 20, 0.94)' : 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Huge 3m-readable typographic countdown numeral
  const fontSize = Math.round(baseRadius * 1.18);
  const scalePop = 1 + (1 - progress) * 0.08;
  ctx.save();
  ctx.translate(cx, cy + 4);
  ctx.scale(scalePop, scalePop);
  ctx.fillStyle = accent;
  ctx.font = `800 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(countdownNumber), 0, 0);
  ctx.restore();

  // 4-segment beat bar indicator
  const safeTotal = Math.max(1, Math.min(8, totalBeats));
  const stepIndex = safeTotal - countdownNumber;
  const barTotalW = Math.min(w * 0.62, 280);
  const gap = 8;
  const segW = (barTotalW - gap * (safeTotal - 1)) / safeTotal;
  const barY = cy + baseRadius + 24;
  const barStartX = cx - barTotalW / 2;

  for (let i = 0; i < safeTotal; i += 1) {
    const sx = barStartX + i * (segW + gap);
    const active = i === stepIndex;
    const passed = i < stepIndex;
    ctx.fillStyle = isDark ? '#27272D' : '#D4D0C7';
    roundRect(ctx, sx, barY, segW, 8, 4);
    ctx.fill();

    if (passed || active) {
      ctx.fillStyle = i === safeTotal - 1 ? '#EF4444' : '#F97316';
      const fillW = passed ? segW : Math.max(6, segW * Math.max(0.18, progress));
      roundRect(ctx, sx, barY, fillW, 8, 4);
      ctx.fill();
    }
  }

  ctx.fillStyle = isDark ? '#F4F4F5' : '#141416';
  ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    locale === 'zh' ? '4 拍预备倒数 · 准备起舞' : '4-BEAT COUNT-IN · GET READY',
    cx,
    barY + 28
  );
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function exportStageSnapshotDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/png');
}
