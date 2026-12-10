import { describe, expect, it } from 'vitest';
import { frameScale, viewOffset } from './framing';

describe('frameScale', () => {
  it('leaves wide screens alone', () => expect(frameScale(16 / 9)).toBe(1));
  it('backs off on a phone in portrait', () => expect(frameScale(390 / 844)).toBeGreaterThan(2));
  it('never backs off more than 3x', () => expect(frameScale(0.1)).toBe(3));
});

describe('viewOffset', () => {
  it('lifts the picture on a phone', () => expect(viewOffset(390, 844)).toEqual({ x: 0, y: 844 * 0.22 }));
  it('shifts it right on a laptop', () => expect(viewOffset(1440, 860).x).toBeLessThan(0));
});
