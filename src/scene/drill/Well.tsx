import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Line, LineBasicMaterial, Vector3,
  type Group,
} from 'three';
import { AHEAD, BIT_TIP, predictedPath, toolfaceFor, wellPath } from '../../animation/steer';
import { DRILL } from '../../geometry/drill';
import { ACCENT } from '../materials';
import { runtime } from '../runtime';

const HOLE = 0.68;
const SEGMENTS = 72;
/** rings ahead of the bit; they stream toward it as the hole is drilled */
const AHEAD_RINGS = 15;
const PATH_POINTS = 64;
const accent = new Color(ACCENT);

const t = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();

/** Writes one circle of `radius` around `centre`, square to `axis`, as line segments, faded by `k`. */
function ring(out: { p: number[]; c: number[] }, centre: Vector3, axis: Vector3, radius: number, k: number) {
  a.set(1, 0, 0);
  if (Math.abs(axis.x) > 0.9) a.set(0, 0, 1);
  a.cross(axis).normalize();
  b.crossVectors(axis, a);
  for (let i = 0; i < SEGMENTS; i++) {
    for (const j of [i, i + 1]) {
      const th = (j / SEGMENTS) * Math.PI * 2;
      c.copy(centre).addScaledVector(a, radius * Math.cos(th)).addScaledVector(b, radius * Math.sin(th));
      out.p.push(c.x, c.y, c.z);
      out.c.push(accent.r * k, accent.g * k, accent.b * k);
    }
  }
}

const lines = (opacity: number) =>
  new LineBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false });

const toGeometry = (out: { p: number[]; c: number[] }) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(out.p, 3));
  g.setAttribute('color', new Float32BufferAttribute(out.c, 3));
  return g;
};

/** The hole around the tool, from the bit up to the bend. */
function holeAround() {
  const out = { p: [] as number[], c: [] as number[] };
  for (let y = BIT_TIP + 0.3; y < -0.2; y += 0.55) ring(out, t.set(0, y, 0), new Vector3(0, 1, 0), HOLE, 0.55);
  return toGeometry(out);
}

/** The hole drilled so far, from above the tool back to the surface: rings along the well path, brightest near the tool. */
function holeBehind() {
  const pts = wellPath(400).map((p) => new Vector3(...p));
  const out = { p: [] as number[], c: [] as number[] };
  // around the motor, up to where the well path starts
  for (let y = 0.35; y < pts[0].y; y += 0.55) ring(out, t.set(0, y, 0), new Vector3(0, 1, 0), HOLE, 0.55);
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    run += pts[i].distanceTo(pts[i - 1]);
    if (run < 0.55) continue;
    run = 0;
    const axis = new Vector3().subVectors(pts[i], pts[i - 1]).normalize();
    ring(out, pts[i], axis, HOLE, Math.max(0.08, 0.55 * Math.exp(-i / 160)));
  }
  return toGeometry(out);
}

/** The well path's centre line. */
function centreLine(points: [number, number, number][]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
  g.setAttribute('color', new Float32BufferAttribute(points.flatMap((_, i) => {
    const k = 0.9 * Math.exp(-i / 140) + 0.1;
    return [accent.r * k, accent.g * k, accent.b * k];
  }), 3));
  return g;
}

/**
 * The well, in the hole frame (tool axis on Y): the hole behind the tool up to the surface, and ahead of the bit
 * the path it will drill next. Sliding, that path curves toward the bend; rotating, it runs straight.
 */
export function Well() {
  const behind = useMemo(() => ({ around: holeAround(), rings: holeBehind(), line: centreLine(wellPath(240)) }), []);
  const ahead = useMemo(() => {
    const ringsGeo = new BufferGeometry();
    ringsGeo.setAttribute('position', new BufferAttribute(new Float32Array(AHEAD_RINGS * SEGMENTS * 6), 3));
    ringsGeo.setAttribute('color', new BufferAttribute(new Float32Array(AHEAD_RINGS * SEGMENTS * 6), 3));
    const line = new BufferGeometry();
    line.setAttribute('position', new BufferAttribute(new Float32Array(PATH_POINTS * 3), 3));
    line.setAttribute('color', new Float32BufferAttribute(Array.from({ length: PATH_POINTS }, (_, i) => {
      const k = 1 - i / PATH_POINTS;
      return [accent.r * k, accent.g * k, accent.b * k];
    }).flat(), 3));
    return { rings: ringsGeo, line };
  }, []);
  const mats = useMemo(() => ({ behind: lines(0.5), line: lines(0.9), ahead: lines(0.9) }), []);
  // <line> in JSX is SVG's, so the two polylines are made here and mounted with <primitive>
  const polylines = useMemo(() => ({ behind: new Line(behind.line, mats.line), ahead: new Line(ahead.line, mats.ahead) }), [behind, ahead, mats]);
  useEffect(() => () => {
    [behind.around, behind.rings, behind.line, ahead.rings, ahead.line].forEach((g) => g.dispose());
    Object.values(mats).forEach((m) => m.dispose());
  }, [behind, ahead, mats]);

  const group = useRef<Group>(null);

  useFrame(() => {
    const path = runtime.state.path;
    const visible = path > 0.01;
    group.current!.visible = visible;
    if (!visible) return;
    mats.behind.opacity = 0.55 * path;
    mats.line.opacity = 0.9 * path;
    mats.ahead.opacity = 0.9 * path;

    // predicted path: a smooth curve from the bit, bent by the toolface while sliding
    const pts = predictedPath(PATH_POINTS, runtime.state.rotary, toolfaceFor(runtime.roll));
    const lp = ahead.line.attributes.position as BufferAttribute;
    pts.forEach((p, i) => lp.setXYZ(i, p[0], p[1], p[2]));
    lp.needsUpdate = true;

    // rings stream toward the bit, as if the tool were moving forward
    const out = { p: [] as number[], c: [] as number[] };
    const spacing = AHEAD / AHEAD_RINGS, shift = (runtime.turn * 0.04) % spacing;
    for (let k = 0; k < AHEAD_RINGS; k++) {
      const d = (k + 1) * spacing - shift, f = d / AHEAD;
      const i = Math.min(PATH_POINTS - 2, Math.floor(f * (PATH_POINTS - 1)));
      const centre = t.fromArray(pts[i]).lerp(new Vector3(...pts[i + 1]), f * (PATH_POINTS - 1) - i);
      const axis = new Vector3(...pts[i + 1]).sub(new Vector3(...pts[i])).normalize();
      ring(out, centre, axis, HOLE * (0.92 - 0.25 * f), (1 - f) * Math.min(1, d * 3) * 0.75);
    }
    (ahead.rings.attributes.position as BufferAttribute).set(out.p);
    (ahead.rings.attributes.color as BufferAttribute).set(out.c);
    ahead.rings.attributes.position.needsUpdate = ahead.rings.attributes.color.needsUpdate = true;
  });

  return (
    <group ref={group}>
      <lineSegments geometry={behind.around} material={mats.behind} frustumCulled={false} />
      {/* the hole behind follows the string above the bend */}
      <group rotation-z={DRILL.bend}>
        <lineSegments geometry={behind.rings} material={mats.behind} frustumCulled={false} />
        <primitive object={polylines.behind} frustumCulled={false} />
      </group>
      <lineSegments geometry={ahead.rings} material={mats.ahead} frustumCulled={false} />
      <primitive object={polylines.ahead} frustumCulled={false} />
    </group>
  );
}
