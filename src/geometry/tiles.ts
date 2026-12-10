import { GROOVES, TILE, TILE_PITCH, TILE_ROW } from './dimensions';

export type Vec3 = [number, number, number];

/** Where one tile sits, in the bearing frame (axis = +Y). */
export interface TilePlacement {
  /** centre of the tile */
  position: Vec3;
  /** unit vector out of the running face */
  normal: Vec3;
  /** unit vector along the face, used to orient the hexagon */
  tangent: Vec3;
  /** 0..1, when the tile drops in during the build sequence */
  order: number;
}

/** Return true to leave a tile out (for example where a groove runs). */
export type SkipFn = (angle: number, y: number) => boolean;

/**
 * Tiles on a cylindrical running face, hexagonally packed.
 * facing +1: the face looks away from the axis (male OD). facing -1: it looks at the axis (female bore).
 * The running face of every tile sits exactly on `radius`.
 */
export function cylinderTiles(radius: number, y0: number, y1: number, facing: 1 | -1, skip?: SkipFn): TilePlacement[] {
  const perRing = Math.floor((2 * Math.PI * radius) / TILE_PITCH);
  const rows = Math.floor((y1 - y0 - TILE.flat - 2 * TILE.gap) / TILE_ROW) + 1;
  const yStart = (y0 + y1) / 2 - ((rows - 1) * TILE_ROW) / 2;
  const centreRadius = radius - (facing * TILE.thickness) / 2;
  const out: TilePlacement[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < perRing; i++) {
      const angle = ((i + (j % 2) * 0.5) / perRing) * Math.PI * 2;
      const y = yStart + j * TILE_ROW;
      if (skip?.(angle, y)) continue;
      const c = Math.cos(angle), s = Math.sin(angle);
      out.push({
        position: [c * centreRadius, y, s * centreRadius],
        normal: [c * facing, 0, s * facing],
        tangent: [-s, 0, c],
        order: (y - y0) / (y1 - y0),
      });
    }
  }
  return out;
}

/**
 * Tiles on an annular thrust face at height y, between radii r0 and r1.
 * facing +1: the face looks along +Y. facing -1: along -Y.
 */
export function faceTiles(r0: number, r1: number, y: number, facing: 1 | -1): TilePlacement[] {
  const out: TilePlacement[] = [];
  const first = r0 + TILE.flat / 2 + TILE.gap, last = r1 - TILE.flat / 2 - TILE.gap;
  for (let j = 0, r = first; r <= last + 1e-9; j++, r = first + j * TILE_ROW) {
    const perRing = Math.floor((2 * Math.PI * r) / TILE_PITCH);
    for (let i = 0; i < perRing; i++) {
      const angle = ((i + (j % 2) * 0.5) / perRing) * Math.PI * 2;
      const c = Math.cos(angle), s = Math.sin(angle);
      out.push({
        position: [r * c, y - (facing * TILE.thickness) / 2, r * s],
        normal: [0, facing, 0],
        tangent: [-s, 0, c],
        order: 0.9,
      });
    }
  }
  return out;
}

/**
 * Tiles on a sphere of the given radius between two latitudes (radians, 0 = equator, measured toward +Y).
 * facing +1: tiles look away from the centre (a ball). facing -1: toward it (a cup).
 * Rows are one full pitch apart, so the circles around neighbouring tiles never touch, whatever their angles.
 */
export function sphereTiles(radius: number, lat0: number, lat1: number, facing: 1 | -1): TilePlacement[] {
  const rowAngle = TILE_PITCH / radius;
  const rows = Math.floor((lat1 - lat0 - TILE.flat / radius) / rowAngle) + 1;
  const start = (lat0 + lat1) / 2 - ((rows - 1) * rowAngle) / 2;
  const centre = radius - (facing * TILE.thickness) / 2;
  const out: TilePlacement[] = [];
  for (let j = 0; j < rows; j++) {
    const lat = start + j * rowAngle;
    const ring = radius * Math.cos(lat);
    const perRing = Math.floor((2 * Math.PI * ring) / TILE_PITCH);
    for (let i = 0; i < perRing; i++) {
      const angle = ((i + (j % 2) * 0.5) / perRing) * Math.PI * 2;
      const c = Math.cos(angle), s = Math.sin(angle), cl = Math.cos(lat), sl = Math.sin(lat);
      const n: Vec3 = [cl * c, sl, cl * s];
      out.push({
        position: [n[0] * centre, n[1] * centre, n[2] * centre],
        normal: [n[0] * facing, n[1] * facing, n[2] * facing],
        tangent: [-s, 0, c],
        order: (lat - lat0) / (lat1 - lat0),
      });
    }
  }
  return out;
}

/** True where a helical flush groove crosses the running face. Shared with the matrix shader. */
export function inGroove(angle: number, y: number): boolean {
  const g = ((angle / (2 * Math.PI)) * GROOVES.count + y * GROOVES.helix) % 1;
  return (g + 1) % 1 < GROOVES.width;
}
