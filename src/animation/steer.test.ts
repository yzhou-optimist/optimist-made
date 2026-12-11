import { describe, expect, it } from 'vitest';
import { AHEAD, arcStep, BIT_TIP, predictedPath, toolfaceFor, wellPath } from './steer';
import { annulusPoint, borePoint } from './mud';
import { DRILL } from '../geometry/drill';

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('steering', () => {
  it('a straight line has no sideways part', () => {
    expect(arcStep(2, 0)).toEqual([0, 2]);
  });

  it('an arc keeps its length', () => {
    const pts = predictedPath(200, 0, 0);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
    expect(len).toBeCloseTo(AHEAD, 2);
  });

  it('rotating drills straight ahead; sliding curves toward the toolface', () => {
    const straight = predictedPath(10, 1, 0).at(-1)!;
    expect(straight).toEqual([0, BIT_TIP - AHEAD, 0]);
    const curved = predictedPath(10, 0, toolfaceFor(0)).at(-1)!;
    expect(curved[0]).toBeLessThan(-0.5);
  });

  it('the well path climbs from the tool to the surface', () => {
    const pts = wellPath(50);
    expect(pts[0][1]).toBeGreaterThan(DRILL.topSub.top);
    expect(pts.at(-1)![0]).toBeLessThan(-6);
  });
});

describe('mud', () => {
  it('runs down the bore, inside the mandrel', () => {
    for (let u = 0; u <= 1; u += 0.1) expect(Math.hypot(borePoint(u, 1, 1)[0], borePoint(u, 1, 1)[2])).toBeLessThan(DRILL.mandrel.bore);
  });
  it('comes back up outside the housing', () => {
    const p = annulusPoint(0.6, 0, 0.5);
    expect(Math.hypot(p[0], p[2])).toBeGreaterThan(DRILL.housing.od);
  });
});
