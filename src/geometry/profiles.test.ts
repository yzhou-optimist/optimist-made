import { describe, expect, it } from 'vitest';
import { D, FEMALE_BORE, TILE } from './dimensions';
import { buildLayout, signedArea, type LayoutId } from './profiles';

const LAYOUTS: LayoutId[] = ['journal', 'thrust', 'grooved', 'stack', 'nested', 'spherical'];

describe.each(LAYOUTS)('layout %s', (id) => {
  const l = buildLayout(id);
  const loops = [...l.maleBody, ...l.femaleBody, ...l.maleMatrix, ...l.femaleMatrix];

  it('draws every cross-section counter-clockwise, so surfaces face outward', () => {
    for (const loop of loops) expect(signedArea(loop)).toBeGreaterThan(0);
  });

  it('keeps every point off the axis', () => {
    for (const loop of loops) for (const [r] of loop) expect(r).toBeGreaterThan(0);
  });

  it('has carbide on both halves', () => {
    expect(l.maleTiles.length).toBeGreaterThan(0);
    expect(l.femaleTiles.length).toBeGreaterThan(0);
  });

  it.skipIf(id === 'spherical')('leaves a running gap between male and female', () => {
    const maleMax = Math.max(...l.maleMatrix.flatMap((loop) => loop.map(([r]) => r)).filter((r) => r <= D.maleOD));
    const femaleMin = Math.min(...l.femaleMatrix.flatMap((loop) => loop.map(([r]) => r)));
    expect(femaleMin - maleMax).toBeCloseTo(FEMALE_BORE - D.maleOD, 9);
  });
});

describe('layout differences', () => {
  it('only the grooved layout has a groove floor', () => {
    expect(buildLayout('grooved').grooveFloor).toBeDefined();
    expect(buildLayout('journal').grooveFloor).toBeUndefined();
  });

  it('the stack has two modules on a mandrel', () => {
    const l = buildLayout('stack');
    expect(l.femaleBody).toHaveLength(2);
    expect(l.maleBody).toHaveLength(3);
  });

  it('the nested layout has six tiled faces, three on each half', () => {
    const l = buildLayout('nested');
    const radii = (tiles: { position: number[]; normal: number[] }[]) =>
      new Set(tiles.map((t) => (Math.hypot(t.position[0], t.position[2]) + (t.normal[0] * t.position[0] + t.normal[2] * t.position[2] > 0 ? 1 : -1) * (TILE.thickness / 2)).toFixed(3)));
    expect(radii(l.maleTiles).size).toBe(3);
    expect(radii(l.femaleTiles).size).toBe(3);
  });

  it('the spherical cup sits one running gap outside the ball', () => {
    const l = buildLayout('spherical');
    const ball = Math.max(...l.maleTiles.map((t) => Math.hypot(...t.position)));
    const cup = Math.min(...l.femaleTiles.map((t) => Math.hypot(...t.position)));
    expect(cup - ball).toBeGreaterThan(D.gap);
  });

  it('the thrust layout adds tiles on the shoulder faces', () => {
    expect(buildLayout('thrust').maleTiles.length).toBeGreaterThan(buildLayout('journal').maleTiles.length);
  });
});
