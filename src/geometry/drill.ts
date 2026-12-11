/**
 * A directional drilling motor, from the bit up to the power section. Every shape and number here is invented for
 * this page: it is a design study, not a copy of any tool.
 *
 * Frames (all with the tool axis on Y, the bit at the bottom):
 *   lower    bit, bearing section, lower half of the transmission
 *   upper    tilted by BEND at the pivot (y = 0): upper transmission and power section
 *   rotor    inside `upper`, offset and spinning as the motor turns
 *   ball     a joint ball, its +Y pointing away from the shaft
 */
import { D } from './dimensions';
import { add, dot, normalize, polar, scale, sweep, tangential, type MeshData, type V3 } from './mesh';
import { linerMesh, rotorMesh } from './motor';
import { arc, box, deg, type Loop, type Point } from './profiles';
import { cylinderTiles, faceTiles, sphereTiles, type TilePlacement } from './tiles';

const GAP = D.gap;
/** depth of the infiltrated layer under every tiled face */
const LAYER = D.maleOD - D.malePocket;

export const DRILL = {
  /** bend angle of the housing, exaggerated so it reads on screen */
  bend: deg(5),
  housing: { od: 0.5, id: 0.42, bottom: -4.2, top: -0.24 },
  mandrel: { bore: 0.075, od: 0.27, journal: 0.3, bottom: -4.45, top: -0.95, boxOD: 0.42, boxTop: -4.22 },
  radial: { centres: [-3.65, -1.55], band: 0.25, half: 0.3, bore: 0.304, pocket: 0.334, od: 0.418 },
  thrust: { bottom: -3.2, ring: 0.12, count: 6, rotor: [0.27, 0.41], stator: [0.3, 0.418], band: [0.305, 0.4] },
  joint: { ball: 0.15, lower: -0.75, upper: 0.72, shaft: 0.06, od: 0.27, depth: 0.2 },
  collar: { radius: 0.6, half: 0.26 },
  motor: { bottom: 1.0, top: 5.4, liner: 0.36, neck: 0.1 },
  topSub: { bottom: 5.4, top: 5.75 },
  bit: { blades: 6, height: 0.085, width: 0.07, twist: 0.75, cutter: 0.034, cutterLength: 0.035, spacing: 0.082, rake: deg(20) },
  stabilizer: { y0: -3.75, y1: -2.95, base: 0.47, top: 0.6, width: 0.13, twist: 1.0, count: 4 },
} as const;

export interface Solid {
  body: Loop[];
  matrix: Loop[];
  tiles: TilePlacement[];
}
const solid = (): Solid => ({ body: [], matrix: [], tiles: [] });

// ---- bit -------------------------------------------------------------------------------------------------

/** Cutting profile of the bit: centre cone, nose, shoulder, gauge. (radius, axial) */
const BIT_CURVE: Point[] = [[0.05, -5.1], [0.2, -5.21], [0.36, -5.25], [0.5, -5.18], [0.595, -5.03], [0.62, -4.87], [0.62, -4.62]];

export interface ProfilePoint { p: Point; n: Point; s: number }

/** The bit profile sampled smoothly (Catmull-Rom), with outward normals and s = 0..1 along it. */
export function bitProfile(perSegment = 12): ProfilePoint[] {
  const c = [BIT_CURVE[0], ...BIT_CURVE, BIT_CURVE[BIT_CURVE.length - 1]];
  const pts: Point[] = [];
  for (let i = 1; i < c.length - 2; i++) {
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment, t2 = t * t, t3 = t2 * t;
      const f = (j: 0 | 1) =>
        0.5 * (2 * c[i][j] + (-c[i - 1][j] + c[i + 1][j]) * t + (2 * c[i - 1][j] - 5 * c[i][j] + 4 * c[i + 1][j] - c[i + 2][j]) * t2 +
          (-c[i - 1][j] + 3 * c[i][j] - 3 * c[i + 1][j] + c[i + 2][j]) * t3);
      pts.push([f(0), f(1)]);
    }
  }
  pts.push(BIT_CURVE[BIT_CURVE.length - 1]);
  return pts.map((p, i) => {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)];
    const tr = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tr, ty);
    return { p, n: [ty / len, -tr / len] as Point, s: i / (pts.length - 1) };
  });
}

const lift = (pp: ProfilePoint, by: number): Point => [pp.p[0] - by * pp.n[0], pp.p[1] - by * pp.n[1]];
const normal3 = (pp: ProfilePoint, th: number): V3 => [pp.n[0] * Math.cos(th), pp.n[1], pp.n[0] * Math.sin(th)];

export interface Bit {
  body: Loop;
  blades: MeshData[];
  cutters: TilePlacement[];
  nozzles: TilePlacement[];
}

/**
 * A six-blade PDC bit. Blades spiral as they run out from the centre; primary blades reach the centre, secondary
 * ones start at the nose. Cylindrical diamond cutters sit on each blade's leading edge, raked back.
 * The bit turns toward increasing angle, so the leading side of a blade is +tangential.
 */
export function buildBit(): Bit {
  const B = DRILL.bit, prof = bitProfile(), last = prof.length - 1;
  const inset = prof.map((pp) => lift(pp, B.height));
  const body: Loop = [[1e-4, inset[0][1]], ...inset, [DRILL.mandrel.boxOD, -4.56], [DRILL.mandrel.boxOD, DRILL.mandrel.bottom], [1e-4, DRILL.mandrel.bottom]];
  const blades: MeshData[] = [], cutters: TilePlacement[] = [], nozzles: TilePlacement[] = [];
  const angle = (b: number, s: number) => (b * Math.PI * 2) / B.blades + B.twist * s;
  const hw = B.width / 2;

  for (let b = 0; b < B.blades; b++) {
    const first = b % 2 === 0 ? 0 : Math.round(0.28 * last);
    const sections: V3[][] = [];
    for (let i = first; i <= last; i++) {
      const pp = prof[i], th = angle(b, pp.s), t = tangential(th);
      const top = polar(pp.p[0], pp.p[1], th);
      const [br, by] = lift(pp, B.height + 0.02);
      const base = polar(br, by, th);
      sections.push([add(base, scale(t, -hw)), add(top, scale(t, -hw)), add(top, scale(t, hw)), add(base, scale(t, hw))]);
    }
    blades.push(sweep(sections));

    // cutters every `spacing` along the blade's top edge
    let run = 0, next = B.spacing * 0.6;
    for (let i = first + 1; i <= last; i++) {
      run += Math.hypot(prof[i].p[0] - prof[i - 1].p[0], prof[i].p[1] - prof[i - 1].p[1]);
      if (run < next || i === last) continue;
      next += B.spacing;
      const pp = prof[i], th = angle(b, pp.s), t = tangential(th), n = normal3(pp, th);
      const axis = normalize(add(scale(t, Math.cos(B.rake)), scale(n, Math.sin(B.rake))));
      const up = normalize(add(n, scale(axis, -dot(n, axis))));
      const centre = add(add(polar(pp.p[0], pp.p[1], th), scale(t, hw + 0.004 - B.cutterLength / 2)), scale(n, -0.012));
      cutters.push({ position: centre, normal: axis, tangent: up, order: 1 });
    }
  }

  // nozzles on the body between the blades
  const ni = Math.round(0.42 * last);
  for (let k = 0; k < B.blades; k++) {
    const pp = prof[ni], th = angle(k, pp.s) + Math.PI / B.blades;
    const [r, y] = lift(pp, B.height - 0.004);
    nozzles.push({ position: polar(r, y, th), normal: normal3(pp, th), tangent: tangential(th), order: 1 });
  }
  return { body, blades, cutters, nozzles };
}

// ---- bearing section -------------------------------------------------------------------------------------

/** A steel journal band with an infiltrated tiled layer (male, on the mandrel). Points continue a mandrel outline. */
function journal(s: Solid, yc: number): Point[] {
  const { od, journal: j } = DRILL.mandrel, { band, half } = DRILL.radial;
  s.matrix.push(box(od, j, yc - band, yc + band));
  s.tiles.push(...cylinderTiles(j, yc - band, yc + band, 1));
  return [[od, yc - half], [j, yc - half], [j, yc - band], [od, yc - band], [od, yc + band], [j, yc + band], [j, yc + half], [od, yc + half]];
}

/** The matching bore ring, fixed in the housing (female). */
function radialRing(s: Solid, yc: number) {
  const { bore: b, pocket: p, od: o, band: B, half: L } = DRILL.radial;
  s.body.push([[b, yc - L], [o, yc - L], [o, yc + L], [b, yc + L], [b, yc + B], [p, yc + B], [p, yc - B], [b, yc - B]]);
  s.matrix.push(box(b, p, yc - B, yc + B));
  s.tiles.push(...cylinderTiles(b, yc - B, yc + B, -1));
}

/** One ring of the thrust stack, with tiled faces where it meets its neighbours. */
function thrustRing(s: Solid, [ri, ro]: readonly number[], yb: number, yt: number, tiledBelow: boolean, tiledAbove: boolean) {
  const [a, b] = DRILL.thrust.band;
  const pts: Point[] = [[ri, yb]];
  if (tiledBelow) {
    pts.push([a, yb], [a, yb + LAYER], [b, yb + LAYER], [b, yb]);
    s.matrix.push(box(a, b, yb, yb + LAYER));
    s.tiles.push(...faceTiles(a, b, yb, -1));
  }
  pts.push([ro, yb], [ro, yt]);
  if (tiledAbove) {
    pts.push([b, yt], [b, yt - LAYER], [a, yt - LAYER], [a, yt]);
    s.matrix.push(box(a, b, yt - LAYER, yt));
    s.tiles.push(...faceTiles(a, b, yt, 1));
  }
  pts.push([ri, yt]);
  s.body.push(pts);
}

/**
 * Spherical socket around a joint ball centred at c, opening toward -Y (it sits above the ball).
 * Tiled inside where it carries the ball.
 */
function socket(s: Solid, c: number) {
  const { ball, od, depth } = DRILL.joint, b = ball + GAP, m = b + LAYER, top = deg(60);
  const at = (radius: number, a0: number, a1: number) => arc(radius, a0, a1).map(([r, y]): Point => [r, y + c]);
  s.body.push([[m, c], [od, c], [od, c + depth], [1e-4, c + depth], [1e-4, c + b], ...at(b, deg(90), top).slice(1), ...at(m, top, 0)]);
  s.matrix.push([...at(m, 0, top), ...at(b, top, 0)]);
  s.tiles.push(...sphereTiles(b, deg(4), deg(56), -1).map((t) => ({ ...t, position: add(t.position, [0, c, 0]) })));
}

/** Mirror a solid across the plane y = c (and keep its outlines counter-clockwise). */
function mirror(s: Solid, c: number): Solid {
  const m = (l: Loop): Loop => l.map(([r, y]): Point => [r, 2 * c - y]).reverse();
  return {
    body: s.body.map(m),
    matrix: s.matrix.map(m),
    tiles: s.tiles.map((t) => ({ ...t, position: [t.position[0], 2 * c - t.position[1], t.position[2]], normal: [t.normal[0], -t.normal[1], t.normal[2]] })),
  };
}
const join = (a: Solid, b: Solid): Solid => ({ body: [...a.body, ...b.body], matrix: [...a.matrix, ...b.matrix], tiles: [...a.tiles, ...b.tiles] });

/** Everything that turns with the bit in the lower frame: mandrel, journals, thrust rotor rings, lower socket. */
export function buildMandrel(): Solid {
  const s = solid(), M = DRILL.mandrel, T = DRILL.thrust;
  const [low, high] = DRILL.radial.centres;
  s.body.push([
    [M.bore, M.bottom], [M.boxOD, M.bottom], [M.boxOD, M.boxTop], [M.od, M.boxTop],
    ...journal(s, low), ...journal(s, high),
    [M.od, M.top], [M.bore, M.top],
  ]);
  for (let k = 0; k < T.count; k += 2) {
    const yb = T.bottom + k * (T.ring + GAP);
    thrustRing(s, T.rotor, yb, yb + T.ring, k > 0, k < T.count - 1);
  }
  const lower = mirror((() => { const x = solid(); socket(x, DRILL.joint.lower); return x; })(), DRILL.joint.lower);
  return join(s, lower);
}

/** What stays still in the lower frame: housing, bearing rings, thrust stator rings, stabilizer, bend collar. */
export function buildLowerHousing(): Solid & { blades: MeshData[] } {
  const s = solid(), H = DRILL.housing, T = DRILL.thrust, C = DRILL.collar, ch = D.chamfer;
  s.body.push([[H.id, H.bottom], [H.od - ch, H.bottom], [H.od, H.bottom + ch], [H.od, H.top], [H.id, H.top]]);
  for (const yc of DRILL.radial.centres) radialRing(s, yc);
  for (let k = 1; k < T.count; k += 2) {
    const yb = T.bottom + k * (T.ring + GAP);
    thrustRing(s, T.stator, yb, yb + T.ring, true, k < T.count - 1);
  }
  const a = Math.asin(C.half / C.radius);
  s.body.push([[H.id, -C.half], ...arc(C.radius, -a, a), [H.id, C.half]]);

  // spiral stabilizer blades, flush with the housing at both ends
  const St = DRILL.stabilizer, blades: MeshData[] = [];
  for (let b = 0; b < St.count; b++) {
    const sections: V3[][] = [];
    for (let i = 0; i <= 28; i++) {
      const u = i / 28, y = St.y0 + (St.y1 - St.y0) * u;
      const taper = smooth(u / 0.22) * smooth((1 - u) / 0.22);
      const th = (b * Math.PI * 2) / St.count + St.twist * u, t = tangential(th);
      const top = polar(H.od + (St.top - H.od) * taper, y, th), base = polar(St.base, y, th);
      const hw = (St.width / 2) * (0.6 + 0.4 * taper);
      sections.push([add(base, scale(t, -hw)), add(top, scale(t, -hw)), add(top, scale(t, hw)), add(base, scale(t, hw))]);
    }
    blades.push(sweep(sections));
  }
  return { ...s, blades };
}
const smooth = (x: number) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };

/** A joint ball in its own frame: +Y points away from the shaft, the tiled band faces the socket. */
export function buildBall(): Solid {
  const r = DRILL.joint.ball, top = deg(60);
  return {
    body: [[[1e-4, -r], ...arc(r, deg(-90), 0).slice(1), ...arc(r - LAYER, 0, top), ...arc(r, top, deg(90)).slice(0, -1), [1e-4, r]]],
    matrix: [[...arc(r, 0, top), ...arc(r - LAYER, top, 0)]],
    tiles: sphereTiles(r, deg(4), deg(56), 1),
  };
}

// ---- upper frame -----------------------------------------------------------------------------------------

/** Housing above the bend: transmission, stator tube, top sub. */
export function buildUpperHousing(): Loop[] {
  const H = DRILL.housing, Mo = DRILL.motor, S = DRILL.topSub, ch = D.chamfer;
  return [
    [[H.id, -H.top], [H.od, -H.top], [H.od, Mo.top - ch], [H.od - ch, Mo.top], [Mo.liner, Mo.top], [Mo.liner, Mo.bottom], [H.id, Mo.bottom]],
    [[0.12, S.bottom], [0.46, S.bottom], [0.46, S.top - 0.02], [0.44, S.top], [0.12, S.top]],
  ];
}

/** The liner stops a hair inside the housing, so the two surfaces do not fight over the same pixels. */
export const buildLiner = (profile?: number[]): MeshData => linerMesh(DRILL.motor.bottom, DRILL.motor.top, DRILL.motor.liner - 0.002, profile);

/** Rotor, its neck and the upper socket, in the rotor frame. */
export function buildRotor(): Solid & { lobes: MeshData } {
  const s = solid(), Mo = DRILL.motor, J = DRILL.joint;
  socket(s, J.upper);
  s.body.push([[1e-4, J.upper + J.depth], [Mo.neck, J.upper + J.depth], [Mo.neck, Mo.bottom], [1e-4, Mo.bottom]]);
  return { ...s, lobes: rotorMesh(Mo.bottom, Mo.top) };
}
