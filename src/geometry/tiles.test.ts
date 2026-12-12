import { describe, expect, it } from 'vitest';
import { D, TILE, TILE_REACH } from './dimensions';
import { area, clip, inset, penroseRhombs, type P2 } from './penrose';
import { cylinderTiles, faceTiles, inGroove, mirrorTiles, sphereTiles, type Tile } from './tiles';

const len = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0));
const inside = (poly: P2[], p: P2) =>
  poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0; });

describe('penroseRhombs', () => {
  const edge = 1;
  const rhombs = penroseRhombs(0, 0, 20, 12, edge, [3.3, 1.7]);

  it('makes only two shapes: thick and thin rhombs with sides of one length', () => {
    for (const r of rhombs) {
      for (let i = 0; i < 4; i++) expect(len(r.corners[i], r.corners[(i + 1) % 4])).toBeCloseTo(edge, 9);
      const expected = (r.thin ? Math.sin(Math.PI / 5) : Math.sin((2 * Math.PI) / 5)) * edge * edge;
      expect(area(r.corners)).toBeCloseTo(expected, 9); // positive: counter-clockwise
    }
  });

  it('has about golden-ratio more thick rhombs than thin ones, as a Penrose tiling must', () => {
    const thin = rhombs.filter((r) => r.thin).length, thick = rhombs.length - thin;
    expect(thick / thin).toBeGreaterThan(1.45);
    expect(thick / thin).toBeLessThan(1.8);
  });

  it('covers the rectangle exactly once: no holes, no overlaps', () => {
    for (let x = 0.37; x < 20; x += 0.53) {
      for (let y = 0.29; y < 12; y += 0.47) {
        expect(rhombs.filter((r) => inside(r.corners, [x, y])).length).toBe(1);
      }
    }
  });
});

describe('polygon tools', () => {
  const square: P2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  it('insets every edge by the same distance', () => {
    expect(area(inset(square, 0.1))).toBeCloseTo(0.64, 9);
  });
  it('clips to a half-plane', () => {
    expect(area(clip(square, [1, 0], 0.25))).toBeCloseTo(0.75, 9);
  });
});

/** Every tile's running face is a polygon on the surface; check none of them overlap on an unrolled cylinder. */
const unrolled = (t: Tile, r: number): P2[] => t.corners.map((c) => [Math.atan2(c[2], c[0]) * r, c[1]]);

describe('cylinderTiles', () => {
  const tiles = cylinderTiles(0.47, -0.62, 0.62, 1);

  it('covers the band with thousands of tiles', () => {
    expect(tiles.length).toBeGreaterThan(1500);
  });

  it('keeps every tile inside the band, a gap clear of its ends', () => {
    for (const t of tiles) for (const c of t.corners) {
      expect(c[1]).toBeGreaterThanOrEqual(-0.62 + TILE.gap / 2 - 1e-9);
      expect(c[1]).toBeLessThanOrEqual(0.62 - TILE.gap / 2 + 1e-9);
    }
  });

  it('makes every running face flat, touching the surface at its centre, corners never below it', () => {
    for (const t of tiles) {
      expect(Math.hypot(t.position[0], t.position[2]) + TILE.thickness / 2).toBeCloseTo(0.47, 9);
      const face = t.position.map((p, i) => p + (t.normal[i] * TILE.thickness) / 2);
      for (const c of t.corners) {
        const r = Math.hypot(c[0], c[2]);
        expect(r).toBeGreaterThanOrEqual(0.47 - 1e-9);
        expect(r).toBeLessThan(0.47 + TILE.proud + 1e-6);
        expect(c.reduce((a, v, i) => a + (v - face[i]) * t.normal[i], 0)).toBeCloseTo(0, 9); // in the tangent plane
      }
    }
  });

  it('keeps every corner within reach of the tile centre (the section shader relies on it)', () => {
    for (const t of tiles) for (const c of t.corners) expect(len(c, t.position)).toBeLessThan(Math.hypot(TILE_REACH, TILE.thickness / 2));
  });

  it('never overlaps two tiles', () => {
    // sample the band; no point may fall inside two running faces (seam angles included)
    const faces = tiles.map((t) => unrolled(t, 0.47)).filter((f) => f.every((p) => Math.abs(p[0]) < 0.4));
    for (let x = -0.35; x < 0.35; x += 0.0071) {
      for (let y = -0.6; y < 0.6; y += 0.0093) {
        expect(faces.filter((f) => inside(f, [x, y])).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps corners proud of the surface by less than half the running gap, even on a small radius', () => {
    for (const r of [0.15, 0.3, 0.47]) {
      for (const t of cylinderTiles(r, -0.2, 0.2, 1)) for (const c of t.corners) expect(Math.hypot(c[0], c[2]) - r).toBeLessThan(TILE.proud + 1e-6);
    }
    expect(TILE.proud * 2).toBeLessThan(D.gap);
  });

  it('points female tiles at the axis', () => {
    const [t] = cylinderTiles(0.474, -0.1, 0.1, -1);
    expect(t.normal[0] * t.position[0] + t.normal[2] * t.position[2]).toBeLessThan(0);
  });

  it('leaves out tiles where the skip function says so', () => {
    const grooved = cylinderTiles(0.47, -0.62, 0.62, 1, inGroove);
    expect(grooved.length).toBeLessThan(tiles.length);
    expect(grooved.length).toBeGreaterThan(tiles.length * 0.6);
  });

  it('orders tiles from one end of the band to the other', () => {
    const orders = tiles.map((t) => t.order);
    expect(Math.min(...orders)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...orders)).toBeLessThanOrEqual(1);
  });
});

describe('faceTiles', () => {
  it('fits tiles between the inner and outer radius', () => {
    const tiles = faceTiles(0.49, 0.59, 0.66, -1);
    expect(tiles.length).toBeGreaterThan(50);
    for (const t of tiles) for (const c of t.corners) {
      const r = Math.hypot(c[0], c[2]);
      expect(r).toBeGreaterThan(0.49);
      expect(r).toBeLessThan(0.59);
      expect(c[1]).toBe(0.66);
    }
  });
});

describe('sphereTiles', () => {
  const tiles = sphereTiles(0.56, -0.7, 0.7, 1);

  it('touches the sphere with every running face, corners never below it', () => {
    for (const t of tiles) {
      expect(Math.hypot(...t.position) + TILE.thickness / 2).toBeCloseTo(0.56, 9);
      for (const c of t.corners) { expect(Math.hypot(...c)).toBeGreaterThanOrEqual(0.56 - 1e-9); expect(Math.hypot(...c)).toBeLessThan(0.565); }
    }
  });

  it('shrinks tiles toward the poles, keeping their shape', () => {
    const size = (t: Tile) => len(t.corners[0], t.corners[2]) + len(t.corners[1], t.corners[3]);
    const whole = tiles.filter((t) => t.corners.length === 4);
    const equator = whole.filter((t) => Math.abs(t.position[1]) < 0.05), high = whole.filter((t) => Math.abs(t.position[1]) > 0.33);
    const mean = (ts: Tile[]) => ts.reduce((a, t) => a + size(t), 0) / ts.length;
    expect(mean(high)).toBeLessThan(mean(equator) * 0.9);
  });

  it('points cup tiles at the centre', () => {
    for (const t of sphereTiles(0.564, -0.6, 0, -1)) {
      expect(t.normal[0] * t.position[0] + t.normal[1] * t.position[1] + t.normal[2] * t.position[2]).toBeLessThan(0);
    }
  });
});

describe('mirrorTiles', () => {
  it('mirrors corners, centres and normals together', () => {
    const [t] = mirrorTiles(sphereTiles(0.15, 0.1, 0.9, -1), 0);
    expect(t.normal[0] * t.position[0] + t.normal[1] * t.position[1] + t.normal[2] * t.position[2]).toBeLessThan(0); // still faces the centre
    for (const c of t.corners) expect(c[1]).toBeLessThan(0);
  });
});

describe('inGroove', () => {
  it('marks about the groove width fraction of the surface', () => {
    let hits = 0, n = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.01) for (let y = -0.5; y < 0.5; y += 0.01) { n++; if (inGroove(a, y)) hits++; }
    expect(hits / n).toBeCloseTo(0.2, 1);
  });
});
