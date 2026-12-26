import type { ABLoopState, StepUpConfig, StepUpState } from './types.js';

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 1.5;
export const MIN_SEMITONES = -6;
export const MAX_SEMITONES = 6;
export const MIN_LOOP_SPAN_SEC = 0.25;

export const SPEED_PRESETS: readonly number[] = [0.5, 0.7, 0.85, 1.0, 1.25] as const;

export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function clampSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 1.0;
  return roundTo(Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)), 2);
}

export function clampSemitones(semitones: number): number {
  if (!Number.isFinite(semitones)) return 0;
  return Math.round(Math.min(MAX_SEMITONES, Math.max(MIN_SEMITONES, semitones)));
}

/** Frequency/rate multiplier for shifting musical pitch by N semitones. */
export function semitonesToRateRatio(semitones: number): number {
  return Math.pow(2, clampSemitones(semitones) / 12);
}

/** Converts semitones to Web Audio detune cents (100 cents per semitone). */
export function semitonesToCents(semitones: number): number {
  return clampSemitones(semitones) * 100;
}

/** Effective audible BPM after applying speed multiplier. */
export function computeEffectiveBpm(baseBpm: number, speed: number): number {
  const safeBpm = Number.isFinite(baseBpm) && baseBpm > 0 ? baseBpm : 120;
  return roundTo(safeBpm * clampSpeed(speed), 1);
}

/** Formats semitone offset cleanly for hardware LCD readouts. */
export function formatSemitones(semitones: number): string {
  const s = clampSemitones(semitones);
  if (s === 0) return '0 st';
  return s > 0 ? `+${s} st` : `${s} st`;
}

export function createEmptyABLoop(): ABLoopState {
  return { enabled: false, pointA: null, pointB: null };
}

export function clampTime(timeSec: number, durationSec: number): number {
  const safeDuration = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (!Number.isFinite(timeSec)) return 0;
  return Math.min(safeDuration, Math.max(0, timeSec));
}

export function normalizeABLoop(
  pointA: number | null,
  pointB: number | null,
  durationSec: number,
  enabled = true
): ABLoopState {
  const safeDuration = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  const a = pointA === null ? null : clampTime(pointA, safeDuration);
  const b = pointB === null ? null : clampTime(pointB, safeDuration);

  if (a !== null && b !== null) {
    let start = Math.min(a, b);
    let end = Math.max(a, b);
    if (end - start < MIN_LOOP_SPAN_SEC && safeDuration >= MIN_LOOP_SPAN_SEC) {
      end = Math.min(safeDuration, start + MIN_LOOP_SPAN_SEC);
      if (end - start < MIN_LOOP_SPAN_SEC) {
        start = Math.max(0, end - MIN_LOOP_SPAN_SEC);
      }
    }
    return {
      enabled,
      pointA: roundTo(start, 3),
      pointB: roundTo(end, 3),
    };
  }

  return {
    enabled: false,
    pointA: a === null ? null : roundTo(a, 3),
    pointB: b === null ? null : roundTo(b, 3),
  };
}

export function setLoopPointA(
  loop: ABLoopState,
  timeSec: number,
  durationSec: number
): ABLoopState {
  const nextA = clampTime(timeSec, durationSec);
  if (loop.pointB !== null) {
    return normalizeABLoop(nextA, loop.pointB, durationSec, true);
  }
  return { enabled: false, pointA: roundTo(nextA, 3), pointB: null };
}

export function setLoopPointB(
  loop: ABLoopState,
  timeSec: number,
  durationSec: number
): ABLoopState {
  const nextB = clampTime(timeSec, durationSec);
  const anchorA = loop.pointA ?? 0;
  return normalizeABLoop(anchorA, nextB, durationSec, true);
}

export function isLoopReady(loop: ABLoopState): boolean {
  return (
    loop.enabled &&
    loop.pointA !== null &&
    loop.pointB !== null &&
    loop.pointB - loop.pointA >= MIN_LOOP_SPAN_SEC - 1e-6
  );
}

/**
 * Checks whether the current playhead crossed point B and should wrap back to A.
 * Uses a tiny epsilon to avoid missing loop wrap on coarse requestAnimationFrame ticks.
 */
export function shouldWrapABLoop(
  currentTimeSec: number,
  loop: ABLoopState,
  epsilonSec = 0.02
): boolean {
  if (!isLoopReady(loop) || loop.pointB === null) return false;
  return currentTimeSec >= loop.pointB - epsilonSec;
}

export function sanitizeStepUpConfig(config: Partial<StepUpConfig>): StepUpConfig {
  const startSpeed = clampSpeed(config.startSpeed ?? 0.7);
  const rawTarget = clampSpeed(config.targetSpeed ?? 1.0);
  const targetSpeed = Math.max(startSpeed, rawTarget);
  const rawStep = Number.isFinite(config.stepSize ?? 0.05) ? (config.stepSize ?? 0.05) : 0.05;
  const stepSize = roundTo(Math.min(0.25, Math.max(0.01, rawStep)), 2);
  const repeatsPerStep = Math.max(1, Math.min(16, Math.round(config.repeatsPerStep ?? 2)));

  return {
    enabled: Boolean(config.enabled),
    startSpeed,
    targetSpeed,
    stepSize,
    repeatsPerStep,
  };
}

/**
 * Computes the deterministic progression ladder from startSpeed to targetSpeed.
 * Always ends cleanly on targetSpeed without floating-point drift.
 */
export function computeStepLadder(config: StepUpConfig): number[] {
  const clean = sanitizeStepUpConfig(config);
  const ladder: number[] = [];
  let cursor = clean.startSpeed;
  let guard = 0;

  while (cursor < clean.targetSpeed - 1e-6 && guard < 100) {
    ladder.push(roundTo(cursor, 2));
    cursor = roundTo(cursor + clean.stepSize, 2);
    guard += 1;
  }

  if (ladder.length === 0 || ladder[ladder.length - 1] !== clean.targetSpeed) {
    ladder.push(clean.targetSpeed);
  }
  return ladder;
}

export function createStepUpState(config: Partial<StepUpConfig> = {}): StepUpState {
  const clean = sanitizeStepUpConfig(config);
  return {
    config: clean,
    currentSpeed: clean.startSpeed,
    currentStepIndex: 0,
    completedRepeatsInStep: 0,
    totalLoopsCompleted: 0,
    completed: false,
  };
}

export interface StepUpAdvanceResult {
  state: StepUpState;
  steppedUp: boolean;
  reachedTarget: boolean;
  newSpeed: number;
}

/**
 * Advances the auto step-up tempo trainer when one A-B loop iteration finishes.
 */
export function advanceStepUpLoop(state: StepUpState): StepUpAdvanceResult {
  if (!state.config.enabled) {
    return {
      state,
      steppedUp: false,
      reachedTarget: false,
      newSpeed: state.currentSpeed,
    };
  }

  const ladder = computeStepLadder(state.config);
  const nextTotal = state.totalLoopsCompleted + 1;
  const nextRepeats = state.completedRepeatsInStep + 1;
  const isAtFinalStep = state.currentStepIndex >= ladder.length - 1;

  if (nextRepeats < state.config.repeatsPerStep) {
    const updated: StepUpState = {
      ...state,
      completedRepeatsInStep: nextRepeats,
      totalLoopsCompleted: nextTotal,
    };
    return {
      state: updated,
      steppedUp: false,
      reachedTarget: false,
      newSpeed: updated.currentSpeed,
    };
  }

  if (isAtFinalStep) {
    const updated: StepUpState = {
      ...state,
      currentSpeed: ladder[ladder.length - 1],
      currentStepIndex: ladder.length - 1,
      completedRepeatsInStep: state.config.repeatsPerStep,
      totalLoopsCompleted: nextTotal,
      completed: true,
    };
    return {
      state: updated,
      steppedUp: false,
      reachedTarget: !state.completed,
      newSpeed: updated.currentSpeed,
    };
  }

  const nextIndex = state.currentStepIndex + 1;
  const nextSpeed = ladder[nextIndex];
  const updated: StepUpState = {
    ...state,
    currentSpeed: nextSpeed,
    currentStepIndex: nextIndex,
    completedRepeatsInStep: 0,
    totalLoopsCompleted: nextTotal,
    completed: false,
  };

  return {
    state: updated,
    steppedUp: true,
    reachedTarget: false,
    newSpeed: nextSpeed,
  };
}
