/**
 * Penrose rhomb tiling (thick 72° and thin 36° rhombs), built with de Bruijn's pentagrid method,
 * plus the small polygon tools used to turn rhombs into tiles (inset for the gap, clip to a boundary).
 *
 * The pattern never repeats: five-fold stars and decagons appear everywhere, but no two patches are the same.
 * It needs only two tile shapes, and each is a four-sided prism, which keeps the triangle count low.
 */

export type P2 = [number, number];

/** The five grid directions, 72° apart. */
const E: P2[] = Array.from({ length: 5 }, (_, k) => [Math.cos((2 * Math.PI * k) / 5), Math.sin((2 * Math.PI * k) / 5)]);
/** Grid offsets. They sum to zero (a true Penrose tiling) and are generic, so no three grid lines meet in a point. */
const GAMMA = [0.137, 0.271, -0.059, 0.412, -0.761];

export interface Rhomb {
  /** counter-clockwise */
  corners: P2[];
  thin: boolean;
}

const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];

/**
 * Every rhomb (edge length `edge`) that touches the rectangle [x0, x1] × [y0, y1].
 * `shift` slides the tiling under the rectangle, so different surfaces show different patches.
 *
 * Pentagrid: five families of parallel lines. Each crossing of two lines becomes one rhomb, whose sides are the
 * two families' directions. Where it lands follows from which strip of every family the crossing sits in.
 */
export function penroseRhombs(x0: number, y0: number, x1: number, y1: number, edge: number, shift: P2 = [0, 0]): Rhomb[] {
  // the rectangle in tiling units (edge 1); a tiling point T sits within about 1.3 grid units of 2.5 p
  const bx0 = x0 / edge + shift[0], by0 = y0 / edge + shift[1], bx1 = x1 / edge + shift[0], by1 = y1 / edge + shift[1];
  const m = 2, gx0 = bx0 / 2.5 - m, gy0 = by0 / 2.5 - m, gx1 = bx1 / 2.5 + m, gy1 = by1 / 2.5 + m;

  const out: Rhomb[] = [];
  const K = [0, 0, 0, 0, 0];
  for (let r = 0; r < 5; r++) {
    const er = E[r];
    // grid lines of family r that cross the (grid-space) box
    const proj = [gx0 * er[0] + gy0 * er[1], gx1 * er[0] + gy0 * er[1], gx0 * er[0] + gy1 * er[1], gx1 * er[0] + gy1 * er[1]];
    const krMin = Math.floor(Math.min(...proj) - GAMMA[r]), krMax = Math.ceil(Math.max(...proj) - GAMMA[r]);
    for (let kr = krMin; kr <= krMax; kr++) {
      const a = kr + GAMMA[r];
      // the part of line kr inside the box: p = a er + t (-er.y, er.x)
      let t0 = -Infinity, t1 = Infinity;
      const span = (base: number, slope: number, lo: number, hi: number) => {
        if (Math.abs(slope) < 1e-12) { if (base < lo || base > hi) t0 = Infinity; return; }
        const u = (lo - base) / slope, v = (hi - base) / slope;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      };
      span(a * er[0], -er[1], gx0, gx1);
      span(a * er[1], er[0], gy0, gy1);
      if (t0 > t1) continue;
      for (let s = r + 1; s < 5; s++) {
        const es = E[s], det = er[0] * es[1] - er[1] * es[0], thin = s - r === 2 || s - r === 3;
        // lines of family s crossing that segment
        const along = -er[1] * es[0] + er[0] * es[1], at = a * dot(er, es);
        const q0 = at + t0 * along - GAMMA[s], q1 = at + t1 * along - GAMMA[s];
        for (let ks = Math.floor(Math.min(q0, q1)); ks <= Math.ceil(Math.max(q0, q1)); ks++) {
          const b = ks + GAMMA[s];
          const px = (a * es[1] - b * er[1]) / det, py = (er[0] * b - es[0] * a) / det;
          let vx = 0, vy = 0;
          for (let j = 0; j < 5; j++) {
            K[j] = j === r ? kr : j === s ? ks : Math.ceil(px * E[j][0] + py * E[j][1] - GAMMA[j]);
            vx += K[j] * E[j][0]; vy += K[j] * E[j][1];
          }
          // corners: V, V + er, V + er + es, V + es
          const cx = [vx, vx + er[0], vx + er[0] + es[0], vx + es[0]], cy = [vy, vy + er[1], vy + er[1] + es[1], vy + es[1]];
          if (Math.max(cx[0], cx[1], cx[2], cx[3]) < bx0 || Math.min(cx[0], cx[1], cx[2], cx[3]) > bx1 ||
              Math.max(cy[0], cy[1], cy[2], cy[3]) < by0 || Math.min(cy[0], cy[1], cy[2], cy[3]) > by1) continue;
          const corners = cx.map((x, i): P2 => [(x - shift[0]) * edge, (cy[i] - shift[1]) * edge]);
          out.push({ corners: det > 0 ? corners : corners.reverse(), thin });
        }
      }
    }
  }
  return out;
}

/** Signed area, positive for counter-clockwise. */
export function area(poly: P2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function centroid(poly: P2[]): P2 {
  let cx = 0, cy = 0, a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], w = p[0] * q[1] - q[0] * p[1];
    a += w; cx += (p[0] + q[0]) * w; cy += (p[1] + q[1]) * w;
  }
  return [cx / (3 * a), cy / (3 * a)];
}

/** Move every edge of a convex counter-clockwise polygon inward by d (half the gap between tiles). */
export function inset(poly: P2[], d: number): P2[] {
  const n = poly.length;
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const normal: P2 = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len]; // inward for counter-clockwise
    return { normal, c: dot(normal, p) + d };
  });
  return lines.map((l, i) => {
    const m = lines[(i - 1 + n) % n], det = m.normal[0] * l.normal[1] - m.normal[1] * l.normal[0];
    return [(m.c * l.normal[1] - l.c * m.normal[1]) / det, (m.normal[0] * l.c - l.normal[0] * m.c) / det] as P2;
  });
}

/** Keep the part of a convex polygon where p · normal >= c. */
export function clip(poly: P2[], normal: P2, c: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dp = dot(p, normal) - c, dq = dot(q, normal) - c;
    if (dp >= 0) out.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}
