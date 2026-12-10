import { describe, expect, it } from 'vitest';
import { damp, easeInOutCubic, introAt, morphAt, PROCESS, processAt, smoothstep } from './timeline';

describe('easing', () => {
  it('smoothstep is clamped and symmetric', () => {
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(2)).toBe(1);
    expect(smoothstep(0.5)).toBe(0.5);
  });
  it('easeInOutCubic starts and ends in place', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
  });
  it('damp reaches the same place at any frame rate', () => {
    let a = 0, b = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 1, 1 / 60, 3);
    for (let i = 0; i < 30; i++) b = damp(b, 1, 1 / 30, 3);
    expect(a).toBeCloseTo(b, 10);
  });
});

describe('processAt', () => {
  it('starts with nothing placed', () => {
    expect(processAt(0)).toMatchObject({ tiles: 0, fill: 0, grind: 0, step: 0, done: false });
  });
  it('runs the steps in order: tiles, then matrix, then grinding', () => {
    const mid = processAt((PROCESS.fill[0] + PROCESS.fill[1]) / 2);
    expect(mid.tiles).toBe(1);
    expect(mid.fill).toBeGreaterThan(0);
    expect(mid.grind).toBe(0);
    expect(mid.step).toBe(1);
    expect(processAt(PROCESS.grind[0] + 0.5)).toMatchObject({ grinding: true, step: 2 });
  });
  it('finishes complete', () => {
    expect(processAt(PROCESS.end + 0.1)).toMatchObject({ tiles: 1, fill: 1, grind: 1, grinding: false, done: true });
  });
});

describe('introAt', () => {
  it('draws outlines before the solids', () => {
    const f = introAt(1.2);
    expect(f.edgeFront).toBeGreaterThan(f.scanFront);
  });
  it('hands over and ends', () => {
    expect(introAt(3.55)).toMatchObject({ handoff: true, done: false });
    expect(introAt(4).done).toBe(true);
  });
});

describe('morphAt', () => {
  it('hides the old layout, then swaps, then reveals the new one', () => {
    expect(morphAt(0).front).toBe(1);
    expect(morphAt(0.7).front).toBe(0);
    expect(morphAt(0.7).swap).toBe(false);
    expect(morphAt(0.8).swap).toBe(true);
    expect(morphAt(2)).toMatchObject({ front: 1, done: true });
  });
});
