import { D, FEMALE_BORE } from './dimensions';
import { cylinderTiles, faceTiles, inGroove, sphereTiles, type TilePlacement } from './tiles';

/** A point of a cross-section: radius from the axis, then position along the axis. */
export type Point = [r: number, y: number];
/** A closed cross-section, counter-clockwise in (r, y). Revolving it around the axis gives a solid. */
export type Loop = Point[];

export type LayoutId = 'journal' | 'thrust' | 'grooved' | 'stack' | 'nested' | 'spherical' | 'gyro';

/** Everything needed to draw one bearing layout. */
export interface Layout {
  maleBody: Loop[];
  femaleBody: Loop[];
  maleMatrix: Loop[];
  femaleMatrix: Loop[];
  maleTiles: TilePlacement[];
  femaleTiles: TilePlacement[];
  /** floor of the flush grooves, if this layout has them */
  grooveFloor?: { radius: number; y0: number; y1: number };
  /** parts that tumble on their own axis instead of riding with the male or the female */
  orbits?: Orbit[];
}

type Euler = [x: number, y: number, z: number];

/**
 * A free part. It turns about an axis set by `axis` (Euler angles) at `rate` times the spin, and its own poles are
 * tipped away from that axis by `tilt`, so it visibly tumbles instead of just spinning in place.
 */
export interface Orbit {
  body: Loop[];
  matrix: Loop[];
  tiles: TilePlacement[];
  axis: Euler;
  tilt: Euler;
  rate: number;
}

/** Shoelace area in (r, y). Positive means counter-clockwise, which gives outward-facing surfaces. */
export function signedArea(loop: Loop): number {
  let a = 0;
  for (let i = 0; i < loop.length; i++) {
    const [r0, y0] = loop[i], [r1, y1] = loop[(i + 1) % loop.length];
    a += r0 * y1 - r1 * y0;
  }
  return a / 2;
}

export const box = (r0: number, r1: number, y0: number, y1: number): Loop => [[r0, y0], [r1, y0], [r1, y1], [r0, y1]];

/** Male part centred at yc: a steel tube with a pocket under the wear band (half-length bandHalf). */
export function maleLoop(yc: number, halfLength: number, bandHalf: number): Loop {
  const { bore, malePocket: p, maleOD: o, chamfer: ch } = D;
  return [
    [bore, yc - halfLength], [o - ch, yc - halfLength], [o, yc - halfLength + ch],
    [o, yc - bandHalf], [p, yc - bandHalf], [p, yc + bandHalf], [o, yc + bandHalf],
    [o, yc + halfLength - ch], [o - ch, yc + halfLength], [bore, yc + halfLength],
  ];
}

/** Female housing centred at yc, with a pocket behind the wear band in its bore. */
export function femaleLoop(yc: number, halfLength: number, bandHalf: number): Loop {
  const { femalePocket: p, femaleOD: o, chamfer: ch } = D, b = FEMALE_BORE;
  return [
    [b, yc - halfLength], [o - ch, yc - halfLength], [o, yc - halfLength + ch],
    [o, yc + halfLength - ch], [o - ch, yc + halfLength], [b, yc + halfLength],
    [b, yc + bandHalf], [p, yc + bandHalf], [p, yc - bandHalf], [b, yc - bandHalf],
  ];
}

function emptyLayout(): Layout {
  return { maleBody: [], femaleBody: [], maleMatrix: [], femaleMatrix: [], maleTiles: [], femaleTiles: [] };
}

/** One male + female pair with wear bands of half-length bandHalf, centred at yc. */
function addJournal(l: Layout, yc: number, maleHalf: number, femaleHalf: number, bandHalf: number, grooved = false) {
  l.maleBody.push(maleLoop(yc, maleHalf, bandHalf));
  l.maleMatrix.push(box(D.malePocket, D.maleOD, yc - bandHalf, yc + bandHalf));
  l.femaleBody.push(femaleLoop(yc, femaleHalf, bandHalf));
  l.femaleMatrix.push(box(FEMALE_BORE, D.femalePocket, yc - bandHalf, yc + bandHalf));
  l.maleTiles.push(...cylinderTiles(D.maleOD, yc - bandHalf, yc + bandHalf, 1, grooved ? inGroove : undefined));
  l.femaleTiles.push(...cylinderTiles(FEMALE_BORE, yc - bandHalf, yc + bandHalf, -1));
}

/** Male with a flange whose tiled face meets a tiled end face on the female: radial and thrust in one pair. */
function addThrust(l: Layout) {
  const { bore, malePocket: p, maleOD: o, chamfer: ch, femalePocket: fp, femaleOD: fo } = D;
  const b = FEMALE_BORE, band = 0.62, face = 0.66, depth = 0.03, r0 = 0.49, r1 = 0.59, flangeOD = 0.62, end = 0.825;
  l.maleBody.push([
    [bore, -0.8], [o - ch, -0.8], [o, -0.8 + ch], [o, -band], [p, -band], [p, band], [o, band], [o, face],
    [r0, face], [r0, face + depth], [r1, face + depth], [r1, face], [flangeOD, face],
    [flangeOD, end - ch], [flangeOD - ch, end], [bore, end],
  ]);
  l.maleMatrix.push(box(p, o, -band, band), box(r0, r1, face, face + depth));
  const ff = face - D.gap; // female end face, one running gap short of the flange
  l.femaleBody.push([
    [b, -0.75], [fo - ch, -0.75], [fo, -0.75 + ch], [fo, ff - ch], [fo - ch, ff],
    [r1, ff], [r1, ff - depth], [r0, ff - depth], [r0, ff], [b, ff],
    [b, band], [fp, band], [fp, -band], [b, -band],
  ]);
  l.femaleMatrix.push(box(b, fp, -band, band), box(r0, r1, ff - depth, ff));
  l.maleTiles.push(...cylinderTiles(o, -band, band, 1), ...faceTiles(r0, r1, face, -1));
  l.femaleTiles.push(...cylinderTiles(b, -band, band, -1), ...faceTiles(r0, r1, ff, 1));
}

/**
 * Three running gaps, interleaved like two combs: the male has two fingers joined by a flange at one end,
 * the female has two fingers joined at the other. Six tiled faces. It slides apart toward -Y.
 */
function addNested(l: Layout) {
  const g = D.gap, t = D.maleOD - D.malePocket, band = 0.6, ch = D.chamfer;
  // running radii, inside out: male face, female face, female face, male face, male face, female face
  const r1 = D.maleOD, r2 = r1 + g, r3 = 0.62, r4 = r3 + g, r5 = 0.77, r6 = r5 + g, outer = 0.92;
  const lo = -0.78, hi = 0.82, top = 0.92, bottom = -0.92, fTop = 0.78, fBottom = -0.82;
  l.maleBody.push([
    [D.bore, lo], [r1, lo], [r1, -band], [r1 - t, -band], [r1 - t, band], [r1, band], [r1, hi],
    [r4, hi], [r4, band], [r4 + t, band], [r4 + t, -band], [r4, -band], [r4, lo],
    [r5, lo], [r5, -band], [r5 - t, -band], [r5 - t, band], [r5, band], [r5, top - ch], [r5 - ch, top], [D.bore, top],
  ]);
  l.maleMatrix.push(box(r1 - t, r1, -band, band), box(r4, r4 + t, -band, band), box(r5 - t, r5, -band, band));
  l.maleTiles.push(...cylinderTiles(r1, -band, band, 1), ...cylinderTiles(r4, -band, band, -1), ...cylinderTiles(r5, -band, band, 1));
  l.femaleBody.push([
    [r2, bottom], [outer - ch, bottom], [outer, bottom + ch], [outer, fTop],
    [r6, fTop], [r6, band], [r6 + t, band], [r6 + t, -band], [r6, -band], [r6, fBottom],
    [r3, fBottom], [r3, -band], [r3 - t, -band], [r3 - t, band], [r3, band], [r3, fTop],
    [r2, fTop], [r2, band], [r2 + t, band], [r2 + t, -band], [r2, -band],
  ]);
  l.femaleMatrix.push(box(r2, r2 + t, -band, band), box(r3 - t, r3, -band, band), box(r6, r6 + t, -band, band));
  l.femaleTiles.push(...cylinderTiles(r2, -band, band, -1), ...cylinderTiles(r3, -band, band, 1), ...cylinderTiles(r6, -band, band, -1));
}

/** Points on a circle of radius `radius` around the origin, from latitude a0 to a1 (radians), as (r, y). */
export function arc(radius: number, a0: number, a1: number): Point[] {
  const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 90)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / steps;
    return [radius * Math.cos(a), radius * Math.sin(a)] as Point;
  });
}
export const deg = (d: number) => (d * Math.PI) / 180;

/** A spherical shell between two radii and latitudes, as a closed loop (counter-clockwise). */
const shell = (inner: number, outer: number, lat: number): Loop => [...arc(outer, -lat, lat), ...arc(inner, lat, -lat)];

/**
 * Female cup below the equator of a sphere of radius `bore`: a tiled spherical seat in a round housing.
 * Open at the top, so it can slide off toward -Y.
 */
function addCup(l: Layout, bore: number, od: number, seatDeg: number) {
  const Rf = bore + 0.034, ch = D.chamfer, end = deg(-seatDeg - 6), seat = deg(-seatDeg), top = 0;
  const yEnd = bore * Math.sin(end);
  l.femaleBody.push([
    [bore * Math.cos(end), yEnd - 0.06], [od - ch, yEnd - 0.06], [od, yEnd - 0.06 + ch], [od, top - ch], [od - ch, top],
    [Rf, top], ...arc(Rf, top, seat), ...arc(bore, seat, end), [bore * Math.cos(end), yEnd],
  ]);
  l.femaleMatrix.push([...arc(Rf, seat, top), ...arc(bore, top, seat)]);
  l.femaleTiles.push(...sphereTiles(bore, seat, top, -1));
}

/**
 * Gyro: a tiled core ball, two tiled spherical shells and a tiled cup, all concentric.
 * Concentric spheres can turn about any axis without touching, so each shell tumbles on its own tilted axis
 * while carbide always faces carbide across every gap.
 */
function addGyro(l: Layout) {
  const t = D.maleOD - D.malePocket, g = D.gap, band = deg(70), lat = deg(80);
  const core = 0.34, a = [core + g, 0.52] as const, b = [0.52 + g, 0.7] as const, cup = 0.7 + g;
  // core ball with an axle hole, riding on the male
  const coreLat = deg(72);
  l.maleBody.push([...arc(core - t, -coreLat, coreLat), [0.08, (core - t) * Math.sin(coreLat)], [0.08, -(core - t) * Math.sin(coreLat)]]);
  l.maleMatrix.push(shell(core - t, core, coreLat));
  l.maleTiles.push(...sphereTiles(core, -band + deg(4), band - deg(4), 1));
  const orbit = ([inner, outer]: readonly [number, number], axis: Euler, tilt: Euler, rate: number): Orbit => ({
    body: [shell(inner + t, outer - t, lat)],
    matrix: [shell(inner, inner + t, lat), shell(outer - t, outer, lat)],
    tiles: [...sphereTiles(inner, -band - deg(6), band + deg(6), -1), ...sphereTiles(outer, -band - deg(6), band + deg(6), 1)],
    axis,
    tilt,
    rate,
  });
  l.orbits = [orbit(a, [0, 0, 0.5], [1.25, 0, 0], 1.6), orbit(b, [0.6, 0, 0], [0, 0, -1.1], -1.1)];
  addCup(l, cup, 0.9, 46);
}

/** A tiled ball on a shaft, turning in a tiled cup below its equator. The cup slides off toward -Y. */
function addSpherical(l: Layout) {
  const t = D.maleOD - D.malePocket, R = 0.56, Rp = R - t, Rb = R + D.gap, Rf = Rb + 0.034;
  const shaftIn = 0.22, shaftOut = 0.3, flat = Math.acos(0.32 / R), band = deg(40);
  const yFlat = R * Math.sin(flat);
  l.maleBody.push([
    [shaftIn, -1.0], [shaftOut, -1.0], [shaftOut, -yFlat],
    ...arc(R, -flat, -band), ...arc(Rp, -band, band), ...arc(R, band, flat),
    [shaftOut, yFlat], [shaftOut, 1.0], [shaftIn, 1.0],
  ]);
  l.maleMatrix.push([...arc(R, -band, band), ...arc(Rp, band, -band)]);
  l.maleTiles.push(...sphereTiles(R, -band, band, 1));
  const cupEnd = deg(-42), cupBand = deg(-36), cupTop = 0, od = 0.74, ch = D.chamfer;
  const yEnd = Rb * Math.sin(cupEnd);
  l.femaleBody.push([
    [Rb * Math.cos(cupEnd), yEnd - 0.06], [od - ch, yEnd - 0.06], [od, yEnd - 0.06 + ch], [od, cupTop - ch], [od - ch, cupTop],
    [Rf, cupTop], ...arc(Rf, cupTop, cupBand), ...arc(Rb, cupBand, cupEnd), [Rb * Math.cos(cupEnd), yEnd],
  ]);
  l.femaleMatrix.push([...arc(Rf, cupBand, cupTop), ...arc(Rb, cupTop, cupBand)]);
  l.femaleTiles.push(...sphereTiles(Rb, cupBand, cupTop, -1));
}

export function buildLayout(id: LayoutId): Layout {
  const l = emptyLayout();
  switch (id) {
    case 'journal':
      addJournal(l, 0, 0.8, 0.75, 0.62);
      break;
    case 'grooved':
      addJournal(l, 0, 0.8, 0.75, 0.62, true);
      l.grooveFloor = { radius: D.maleOD - 0.014, y0: -0.62, y1: 0.62 };
      break;
    case 'thrust':
      addThrust(l);
      break;
    case 'stack':
      l.maleBody.push([[0.28, -1.0], [D.bore - 0.01, -1.0], [D.bore, -0.99], [D.bore, 0.99], [D.bore - 0.01, 1.0], [0.28, 1.0]]); // mandrel
      addJournal(l, -0.43, 0.39, 0.36, 0.29);
      addJournal(l, 0.43, 0.39, 0.36, 0.29);
      break;
    case 'nested':
      addNested(l);
      break;
    case 'spherical':
      addSpherical(l);
      break;
    case 'gyro':
      addGyro(l);
      break;
  }
  return l;
}
