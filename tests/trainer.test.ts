import { describe, expect, it } from 'vitest';
import {
  advanceStepUpLoop,
  clampSemitones,
  clampSpeed,
  computeEffectiveBpm,
  computeStepLadder,
  createEmptyABLoop,
  createStepUpState,
  formatSemitones,
  isLoopReady,
  normalizeABLoop,
  semitonesToCents,
  semitonesToRateRatio,
  setLoopPointA,
  setLoopPointB,
  shouldWrapABLoop,
} from '../src/engine/trainer.js';

describe('Speed, Pitch Transpose & Effective BPM', () => {
  it('clamps speed smoothly into [0.25, 1.50] and handles non-finite inputs', () => {
    expect(clampSpeed(0.1)).toBe(0.25);
    expect(clampSpeed(2.4)).toBe(1.5);
    expect(clampSpeed(0.854)).toBe(0.85);
    expect(clampSpeed(Number.NaN)).toBe(1.0);
  });

  it('clamps semitones into [-6, +6] and converts accurately to rate ratio & cents', () => {
    expect(clampSemitones(-12)).toBe(-6);
    expect(clampSemitones(9)).toBe(6);
    expect(clampSemitones(2.6)).toBe(3);
    expect(semitonesToCents(-3)).toBe(-300);
    expect(semitonesToRateRatio(0)).toBeCloseTo(1, 6);
    expect(semitonesToRateRatio(6)).toBeCloseTo(Math.SQRT2, 5);
    expect(formatSemitones(0)).toBe('0 st');
    expect(formatSemitones(3)).toBe('+3 st');
    expect(formatSemitones(-2)).toBe('-2 st');
  });

  it('computes effective BPM accurately at slowed and sped-up rates', () => {
    expect(computeEffectiveBpm(120, 0.75)).toBe(90);
    expect(computeEffectiveBpm(120, 0.85)).toBe(102);
    expect(computeEffectiveBpm(96, 1.25)).toBe(120);
  });
});

describe('A-B Loop State Machine', () => {
  it('sets point A then point B and enables loop automatically', () => {
    let loop = createEmptyABLoop();
    expect(isLoopReady(loop)).toBe(false);

    loop = setLoopPointA(loop, 4.0, 16);
    expect(loop.pointA).toBe(4);
    expect(loop.pointB).toBeNull();
    expect(isLoopReady(loop)).toBe(false);

    loop = setLoopPointB(loop, 8.5, 16);
    expect(loop.pointA).toBe(4);
    expect(loop.pointB).toBe(8.5);
    expect(loop.enabled).toBe(true);
    expect(isLoopReady(loop)).toBe(true);
  });

  it('swaps reversed A/B bounds and enforces minimum 0.25s loop width', () => {
    const swapped = normalizeABLoop(10, 4, 16, true);
    expect(swapped.pointA).toBe(4);
    expect(swapped.pointB).toBe(10);

    const tiny = normalizeABLoop(6.0, 6.05, 16, true);
    expect((tiny.pointB ?? 0) - (tiny.pointA ?? 0)).toBeGreaterThanOrEqual(0.25);

    const endEdge = normalizeABLoop(15.95, 16.0, 16, true);
    expect(endEdge.pointB).toBe(16);
    expect(endEdge.pointA).toBe(15.75);
  });

  it('detects loop wrap accurately within epsilon and respects disabled state', () => {
    const active = normalizeABLoop(4, 8, 16, true);
    expect(shouldWrapABLoop(7.5, active)).toBe(false);
    expect(shouldWrapABLoop(7.99, active, 0.02)).toBe(true);
    expect(shouldWrapABLoop(8.1, active)).toBe(true);

    const paused = { ...active, enabled: false };
    expect(shouldWrapABLoop(8.1, paused)).toBe(false);
  });
});

describe('Auto Step-Up Tempo Trainer', () => {
  it('computes clean floating-point-free speed progression ladders', () => {
    const ladder = computeStepLadder({
      enabled: true,
      startSpeed: 0.7,
      targetSpeed: 1.0,
      stepSize: 0.05,
      repeatsPerStep: 2,
    });
    expect(ladder).toEqual([0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0]);
  });

  it('always terminates cleanly on exact targetSpeed when step does not divide evenly', () => {
    const ladder = computeStepLadder({
      enabled: true,
      startSpeed: 0.7,
      targetSpeed: 0.92,
      stepSize: 0.1,
      repeatsPerStep: 1,
    });
    expect(ladder).toEqual([0.7, 0.8, 0.9, 0.92]);
  });

  it('advances speed after repeatsPerStep loops and marks target mastered at the end', () => {
    let state = createStepUpState({
      enabled: true,
      startSpeed: 0.8,
      targetSpeed: 0.9,
      stepSize: 0.05,
      repeatsPerStep: 2,
    });

    // Loop 1 at 0.80 -> stay at 0.80
    let res = advanceStepUpLoop(state);
    expect(res.steppedUp).toBe(false);
    expect(res.newSpeed).toBe(0.8);
    expect(res.state.completedRepeatsInStep).toBe(1);

    // Loop 2 at 0.80 -> advance to 0.85
    res = advanceStepUpLoop(res.state);
    expect(res.steppedUp).toBe(true);
    expect(res.newSpeed).toBe(0.85);
    expect(res.state.currentStepIndex).toBe(1);
    expect(res.state.completedRepeatsInStep).toBe(0);

    // Loop 3 & 4 at 0.85 -> advance to 0.90
    res = advanceStepUpLoop(res.state);
    res = advanceStepUpLoop(res.state);
    expect(res.steppedUp).toBe(true);
    expect(res.newSpeed).toBe(0.9);
    expect(res.reachedTarget).toBe(false);

    // Loop 5 & 6 at 0.90 -> mastered!
    res = advanceStepUpLoop(res.state);
    expect(res.reachedTarget).toBe(false);
    res = advanceStepUpLoop(res.state);
    expect(res.reachedTarget).toBe(true);
    expect(res.state.completed).toBe(true);
    expect(res.state.totalLoopsCompleted).toBe(6);
  });

  it('does not modify speed when step-up trainer is disabled', () => {
    const state = createStepUpState({ enabled: false, startSpeed: 0.75, targetSpeed: 1.0 });
    const res = advanceStepUpLoop(state);
    expect(res.steppedUp).toBe(false);
    expect(res.state.totalLoopsCompleted).toBe(0);
  });
});
