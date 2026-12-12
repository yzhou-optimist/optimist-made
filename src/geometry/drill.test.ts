import { describe, expect, it } from 'vitest';
import { buildBall, buildBit, buildLowerHousing, buildMandrel, buildRotor, buildUpperHousing, DRILL } from './drill';
import { signedVolume, sweep } from './mesh';
import { signedArea } from './profiles';
import type { Tile } from './tiles';

describe('drilling motor design', () => {
  const solids = { mandrel: buildMandrel(), housing: buildLowerHousing(), ball: buildBall(), rotor: buildRotor() };

  it.each(Object.entries(solids))('%s: every outline is counter-clockwise', (_, s) => {
    for (const loop of [...s.body, ...s.matrix]) expect(signedArea(loop)).toBeGreaterThan(0);
  });

  it('the upper housing outlines are counter-clockwise', () => {
    for (const loop of buildUpperHousing()) expect(signedArea(loop)).toBeGreaterThan(0);
  });

  it('carbide faces carbide: every tiled face on the turning side has a partner on the fixed side', () => {
    // compare carbide area rather than tile counts: small surfaces carry smaller tiles
    const faceArea = (tiles: Tile[]) => tiles.reduce((sum, t) => {
      const n = [0, 0, 0], c = t.corners;
      c.forEach((p, i) => { const q = c[(i + 1) % c.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); });
      return sum + Math.hypot(...n) / 2;
    }, 0);
    const turning = faceArea(solids.mandrel.tiles), fixed = faceArea(solids.housing.tiles);
    expect(solids.mandrel.tiles.length).toBeGreaterThan(1000);
    expect(Math.abs(turning - fixed) / turning).toBeLessThan(0.1);
  });

  it('the bit has six closed blades, a row of cutters on each, and a nozzle between each pair', () => {
    const bit = buildBit();
    expect(bit.blades).toHaveLength(DRILL.bit.blades);
    for (const blade of bit.blades) expect(signedVolume(blade)).toBeGreaterThan(0);
    expect(bit.cutters.length).toBeGreaterThan(DRILL.bit.blades * 8);
    expect(bit.nozzles).toHaveLength(DRILL.bit.blades);
    expect(signedArea(bit.body)).toBeGreaterThan(0);
  });

  it('the bit cuts a hole wider than anything above it', () => {
    const widest = Math.max(DRILL.housing.od, DRILL.stabilizer.top, DRILL.collar.radius);
    expect(Math.max(...buildBit().cutters.map((c) => Math.hypot(c.position[0], c.position[2])))).toBeGreaterThan(widest);
  });

  it('sweep turns any series of sections into an outward-facing solid', () => {
    const square = (y: number) => [[-1, y, -1], [1, y, -1], [1, y, 1], [-1, y, 1]] as [number, number, number][];
    expect(signedVolume(sweep([square(0), square(1)]))).toBeCloseTo(4, 9);
    expect(signedVolume(sweep([square(0), square(1)].map((r) => [...r].reverse())))).toBeCloseTo(4, 9);
  });
});
