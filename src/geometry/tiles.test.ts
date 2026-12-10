import { describe, expect, it } from 'vitest';
import { TILE, TILE_CIRCUMRADIUS } from './dimensions';
import { cylinderTiles, faceTiles, inGroove, sphereTiles } from './tiles';

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('cylinderTiles', () => {
  const tiles = cylinderTiles(0.47, -0.62, 0.62, 1);

  it('covers the band with hundreds of tiles', () => {
    expect(tiles.length).toBeGreaterThan(500);
  });

  it('keeps every tile inside the band', () => {
    for (const t of tiles) {
      expect(t.position[1] - TILE.flat / 2).toBeGreaterThanOrEqual(-0.62);
      expect(t.position[1] + TILE.flat / 2).toBeLessThanOrEqual(0.62);
    }
  });

  it('puts the running face of every tile on the surface radius', () => {
    for (const t of tiles) {
      const centre = Math.hypot(t.position[0], t.position[2]);
      expect(centre + TILE.thickness / 2).toBeCloseTo(0.47, 6);
    }
  });

  it('never overlaps two tiles', () => {
    // neighbours in a hex packing are one pitch apart; anything closer than across-flats would overlap
    let closest = Infinity;
    for (let i = 0; i < tiles.length; i++)
      for (let j = i + 1; j < tiles.length; j++) closest = Math.min(closest, dist(tiles[i].position, tiles[j].position));
    expect(closest).toBeGreaterThan(TILE.flat);
  });

  it('points female tiles at the axis', () => {
    const [t] = cylinderTiles(0.474, -0.1, 0.1, -1);
    const outward = [t.position[0], 0, t.position[2]];
    expect(t.normal[0] * outward[0] + t.normal[2] * outward[2]).toBeLessThan(0);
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
    for (const t of tiles) {
      const r = Math.hypot(t.position[0], t.position[2]);
      expect(r - TILE_CIRCUMRADIUS).toBeGreaterThan(0.49 - 1e-9);
      expect(r + TILE_CIRCUMRADIUS).toBeLessThan(0.59 + 0.005);
    }
  });
});

describe('sphereTiles', () => {
  const tiles = sphereTiles(0.56, -0.7, 0.7, 1);

  it('puts every running face on the sphere', () => {
    for (const t of tiles) expect(Math.hypot(...t.position) + TILE.thickness / 2).toBeCloseTo(0.56, 6);
  });

  it('never overlaps two tiles, even where rows of different counts meet', () => {
    let closest = Infinity;
    for (let i = 0; i < tiles.length; i++)
      for (let j = i + 1; j < tiles.length; j++) closest = Math.min(closest, dist(tiles[i].position, tiles[j].position));
    expect(closest).toBeGreaterThan(TILE.flat);
  });

  it('points cup tiles at the centre', () => {
    for (const t of sphereTiles(0.564, -0.6, 0, -1)) {
      expect(t.normal[0] * t.position[0] + t.normal[1] * t.position[1] + t.normal[2] * t.position[2]).toBeLessThan(0);
    }
  });
});

describe('inGroove', () => {
  it('marks about the groove width fraction of the surface', () => {
    let hits = 0, n = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.01) for (let y = -0.5; y < 0.5; y += 0.01) { n++; if (inGroove(a, y)) hits++; }
    expect(hits / n).toBeCloseTo(0.2, 1);
  });
});
