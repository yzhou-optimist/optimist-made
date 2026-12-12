import { GROOVES, TILE } from './dimensions';
import { area, centroid, clip, inset, penroseRhombs, type P2 } from './penrose';

export type Vec3 = [number, number, number];

/** Where one part sits, in the bearing frame (axis = +Y). Used for tiles and for other repeated parts. */
export interface TilePlacement {
  /** centre of the part */
  position: Vec3;
  /** unit vector out of the running face */
  normal: Vec3;
  /** unit vector along the face */
  tangent: Vec3;
  /** 0..1, when the tile drops in during the build sequence */
  order: number;
}

/** One carbide tile: a prism whose flat running face is the polygon `corners`. */
export interface Tile extends TilePlacement {
  /** running-face outline, in the plane touching the surface at the tile's centre */
  corners: Vec3[];
  /** thin (36°) rhomb rather than thick (72°) */
  thin: boolean;
}

/** Return true to leave a tile out (for example where a groove runs). */
export type SkipFn = (angle: number, y: number) => boolean;

/**
 * A flat chart of a surface: a rectangle in (u, v) that the Penrose tiling is laid on, and the map onto the surface.
 * On a cylinder the chart is the surface unrolled, so lengths are true; u wraps around once, which leaves a single
 * straight seam where the tiling is cut (a pattern that never repeats cannot close on itself).
 */
interface Chart {
  u0: number; u1: number; v0: number; v1: number;
  /** tile edge and gap, in chart units */
  edge: number; gap: number;
  map: (p: P2) => Vec3;
  /** unit normal out of the running face */
  normal: (p: P2) => Vec3;
  tangent: (p: P2) => Vec3;
  order: (c: P2) => number;
  /** extra boundary for a tile whose rhomb is centred at c, as half-planes p · n >= k */
  bounds?: (c: P2) => [n: P2, k: number][];
  keep?: (c: P2) => boolean;
  shift?: P2;
}

function chartTiles(ch: Chart): Tile[] {
  const { u0, u1, v0, v1, edge, gap } = ch, g = gap / 2;
  const smallest = 0.3 * edge * edge * Math.sin(Math.PI / 5);
  const out: Tile[] = [];
  for (const rhomb of penroseRhombs(u0, v0, u1, v1, edge, ch.shift)) {
    let poly = inset(rhomb.corners, g);
    // a tile that crosses the edge of the tiled area is cut along it, as a real tile would be ground
    poly = clip(poly, [1, 0], u0 + g);
    poly = clip(poly, [-1, 0], -(u1 - g));
    poly = clip(poly, [0, 1], v0 + g);
    poly = clip(poly, [0, -1], -(v1 - g));
    for (const [n, k] of ch.bounds?.(centroid(rhomb.corners)) ?? []) poly = clip(poly, n, k);
    // slivers left by a cut are dropped: the matrix fills that corner
    if (poly.length < 3 || area(poly) < smallest) continue;
    const c = centroid(poly);
    if (ch.keep && !ch.keep(c)) continue;
    const normal = ch.normal(c), face = ch.map(c), t = TILE.thickness / 2;
    out.push({
      position: [face[0] - normal[0] * t, face[1] - normal[1] * t, face[2] - normal[2] * t],
      normal,
      tangent: ch.tangent(c),
      order: ch.order(c),
      // a tile is flat: its face touches the surface at its centre, like the tangent plane, so on a curved
      // surface the corners stand a hair proud of it (never below it, where the matrix would show through)
      corners: poly.map((p) => {
        const q = ch.map(p), k = (face[0] - q[0]) * normal[0] + (face[1] - q[1]) * normal[1] + (face[2] - q[2]) * normal[2];
        return [q[0] + normal[0] * k, q[1] + normal[1] * k, q[2] + normal[2] * k];
      }),
      thin: rhomb.thin,
    });
  }
  return out;
}

/**
 * Tile edge for a curved surface of radius R. A flat tile on a curve stands proud at its corners; this keeps that
 * under TILE.proud even for the longest tile (a thin rhomb's long diagonal is 1.9 edges), so a male and a female
 * face never meet across the running gap.
 */
export const edgeFor = (radius: number) => Math.min(TILE.edge, Math.sqrt(2 * radius * TILE.proud) / 0.951);

/** A different patch of the tiling for every surface, so neighbouring faces do not look stamped. */
const patch = (seed: number): P2 => [(seed * 7919.3) % 97, (seed * 104729.7) % 89];

/**
 * Tiles on a cylindrical running face.
 * facing +1: the face looks away from the axis (male OD). facing -1: it looks at the axis (female bore).
 * The running face of every tile lies on `radius`.
 */
export function cylinderTiles(radius: number, y0: number, y1: number, facing: 1 | -1, skip?: SkipFn): Tile[] {
  const angle = (p: P2) => p[0] / radius;
  return chartTiles({
    u0: 0, u1: 2 * Math.PI * radius, v0: y0, v1: y1, edge: edgeFor(radius), gap: TILE.gap,
    map: (p) => [radius * Math.cos(angle(p)), p[1], radius * Math.sin(angle(p))],
    normal: (p) => [facing * Math.cos(angle(p)), 0, facing * Math.sin(angle(p))],
    tangent: (p) => [-Math.sin(angle(p)), 0, Math.cos(angle(p))],
    order: (c) => (c[1] - y0) / (y1 - y0),
    keep: skip ? (c) => !skip(angle(c), c[1]) : undefined,
    shift: patch(radius * facing + y0),
  });
}

/**
 * Tiles on an annular thrust face at height y, between radii r0 and r1. The face is flat, so the tiling is laid
 * straight onto it, with no seam. facing +1: the face looks along +Y. facing -1: along -Y.
 */
export function faceTiles(r0: number, r1: number, y: number, facing: 1 | -1): Tile[] {
  const g = TILE.gap / 2;
  return chartTiles({
    u0: -r1, u1: r1, v0: -r1, v1: r1, edge: TILE.edge, gap: TILE.gap,
    map: (p) => [p[0], y, p[1]],
    normal: () => [0, facing, 0],
    tangent: (p) => { const a = Math.atan2(p[1], p[0]); return [-Math.sin(a), 0, Math.cos(a)]; },
    order: () => 0.9,
    // inner circle: the tangent line at the tile; outer circle: a fan of tangent lines across the tile
    bounds: (c) => {
      const a = Math.atan2(c[1], c[0]);
      const lines: [P2, number][] = [[[Math.cos(a), Math.sin(a)], r0 + g]];
      for (let k = -4; k <= 4; k++) lines.push([[-Math.cos(a + k * 0.04), -Math.sin(a + k * 0.04)], -(r1 - g)]);
      return lines;
    },
    keep: (c) => { const r = Math.hypot(c[0], c[1]); return r > r0 && r < r1; },
    shift: patch(r0 + y * facing),
  });
}

/**
 * Tiles on a sphere of the given radius between two latitudes (radians, 0 = equator, measured toward +Y).
 * facing +1: tiles look away from the centre (a ball). facing -1: toward it (a cup).
 * The chart is a Mercator map. It keeps every angle, so each rhomb keeps its shape on the sphere,
 * but tiles shrink toward the pole: the pattern tightens as the sphere closes in.
 */
export function sphereTiles(radius: number, lat0: number, lat1: number, facing: 1 | -1): Tile[] {
  const merc = (lat: number) => radius * Math.log(Math.tan(Math.PI / 4 + lat / 2));
  const latOf = (v: number) => 2 * Math.atan(Math.exp(v / radius)) - Math.PI / 2;
  // tiles are full size where the band comes closest to the equator, smaller toward the pole
  const nearest = lat0 * lat1 <= 0 ? 0 : Math.min(Math.abs(lat0), Math.abs(lat1));
  const edge = edgeFor(radius) / Math.cos(nearest), scale = edge / TILE.edge;
  const unit = (p: P2): Vec3 => {
    const lon = p[0] / radius, lat = latOf(p[1]);
    return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
  };
  return chartTiles({
    u0: 0, u1: 2 * Math.PI * radius, v0: merc(lat0), v1: merc(lat1), edge, gap: TILE.gap * scale,
    map: (p) => { const n = unit(p); return [n[0] * radius, n[1] * radius, n[2] * radius]; },
    normal: (p) => { const n = unit(p); return [n[0] * facing, n[1] * facing, n[2] * facing]; },
    tangent: (p) => [-Math.sin(p[0] / radius), 0, Math.cos(p[0] / radius)],
    order: (c) => (latOf(c[1]) - lat0) / (lat1 - lat0),
    shift: patch(radius * facing + lat0),
  });
}

/** Move tiles by an offset. */
export const moveTiles = (tiles: Tile[], by: Vec3): Tile[] =>
  tiles.map((t) => ({
    ...t,
    position: [t.position[0] + by[0], t.position[1] + by[1], t.position[2] + by[2]],
    corners: t.corners.map((c): Vec3 => [c[0] + by[0], c[1] + by[1], c[2] + by[2]]),
  }));

/** Mirror tiles across the plane y = c. */
export const mirrorTiles = (tiles: Tile[], c: number): Tile[] =>
  tiles.map((t) => ({
    ...t,
    position: [t.position[0], 2 * c - t.position[1], t.position[2]],
    normal: [t.normal[0], -t.normal[1], t.normal[2]],
    corners: t.corners.map((p): Vec3 => [p[0], 2 * c - p[1], p[2]]),
  }));

/** True where a helical flush groove crosses the running face. Shared with the matrix shader. */
export function inGroove(angle: number, y: number): boolean {
  const g = ((angle / (2 * Math.PI)) * GROOVES.count + y * GROOVES.helix) % 1;
  return (g + 1) % 1 < GROOVES.width;
}
