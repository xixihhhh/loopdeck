import type { GridOverlayMode, VideoStageTransform } from './types.js';

export const MIN_ZOOM = 1.0;
export const MAX_ZOOM = 3.0;
export const GRID_MODES: readonly GridOverlayMode[] = [
  'off',
  'axis',
  'thirds',
  'floor',
] as const;

export function createInitialVideoTransform(): VideoStageTransform {
  return {
    mirrored: true,
    zoom: 1.0,
    panX: 0,
    panY: 0,
    panLocked: false,
    grid: 'axis',
    fps: 30,
  };
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1.0;
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) * 100) / 100;
}

/**
 * Clamps normalized pan offsets so zoomed video edges never pull away from the viewport.
 */
export function clampVideoTransform(transform: VideoStageTransform): VideoStageTransform {
  const zoom = clampZoom(transform.zoom);
  const maxPan = Math.max(0, (zoom - 1) / (2 * zoom));
  const panX = Math.max(-maxPan, Math.min(maxPan, Number.isFinite(transform.panX) ? transform.panX : 0));
  const panY = Math.max(-maxPan, Math.min(maxPan, Number.isFinite(transform.panY) ? transform.panY : 0));
  const cleanPanX = Math.round(panX * 10000) / 10000;
  const cleanPanY = Math.round(panY * 10000) / 10000;

  return {
    ...transform,
    zoom,
    panX: cleanPanX === 0 ? 0 : cleanPanX,
    panY: cleanPanY === 0 ? 0 : cleanPanY,
    fps: Math.max(12, Math.min(120, Math.round(transform.fps || 30))),
  };
}

export function applyPanDelta(
  transform: VideoStageTransform,
  deltaPxX: number,
  deltaPxY: number,
  stageWidth: number,
  stageHeight: number
): VideoStageTransform {
  if (transform.panLocked || transform.zoom <= 1.001 || stageWidth <= 0 || stageHeight <= 0) {
    return transform;
  }
  const dx = deltaPxX / (stageWidth * transform.zoom);
  const dy = deltaPxY / (stageHeight * transform.zoom);
  return clampVideoTransform({
    ...transform,
    panX: transform.panX + dx,
    panY: transform.panY + dy,
  });
}

export function cycleGridMode(current: GridOverlayMode): GridOverlayMode {
  const idx = GRID_MODES.indexOf(current);
  return GRID_MODES[(idx + 1) % GRID_MODES.length];
}

/**
 * Steps playhead backward or forward by exact video frames (`[` / `]`).
 */
export function stepVideoFrame(
  currentTimeSec: number,
  frameDelta: number,
  fps: number,
  durationSec: number
): number {
  const safeFps = Math.max(12, Math.min(120, Number.isFinite(fps) ? fps : 30));
  const safeDuration = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  const next = currentTimeSec + frameDelta / safeFps;
  return Math.round(Math.min(safeDuration, Math.max(0, next)) * 10000) / 10000;
}
