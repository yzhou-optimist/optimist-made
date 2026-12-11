/**
 * Minimal triangle meshes as plain arrays, so shapes that are not simple lathes (blades, the twisted motor parts)
 * can be built and tested without three.js. src/scene/meshes.ts turns them into BufferGeometry.
 */
export type V3 = [number, number, number];

export interface MeshData {
  positions: number[];
  indices: number[];
}

/**
 * Skin a series of rings (each the same number of points) with quads.
 * Two rings make a strip; a ring next to a ring of one repeated point makes a cap.
 */
export function loft(rings: V3[][], closed = true): MeshData {
  const n = rings[0].length;
  const positions = rings.flat(2);
  const indices: number[] = [];
  const cols = closed ? n : n - 1;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * n + j, b = i * n + ((j + 1) % n), c = (i + 1) * n + ((j + 1) % n), d = (i + 1) * n + j;
      indices.push(a, b, c, a, c, d);
    }
  }
  return { positions, indices };
}

/** A ring of `n` copies of one point, for closing a loft into a cap. */
export const point = (p: V3, n: number): V3[] => Array.from({ length: n }, () => p);

export function flip(m: MeshData): MeshData {
  const indices = m.indices.slice();
  for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  return { positions: m.positions, indices };
}

export function merge(...meshes: MeshData[]): MeshData {
  const out: MeshData = { positions: [], indices: [] };
  for (const m of meshes) {
    const offset = out.positions.length / 3;
    for (const p of m.positions) out.positions.push(p);
    for (const i of m.indices) out.indices.push(i + offset);
  }
  return out;
}

/** Volume enclosed by a closed mesh; positive when its faces point outward. */
export function signedVolume(m: MeshData): number {
  const p = m.positions;
  let v = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t] * 3, m.indices[t + 1] * 3, m.indices[t + 2] * 3];
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

/**
 * Turn a closed mesh outside-out if needed. The section shader paints back faces as cut faces,
 * so every solid must have its faces pointing outward.
 */
export const ensureOutward = (m: MeshData): MeshData => (signedVolume(m) < 0 ? flip(m) : m);

/**
 * A closed solid swept through a series of cross-sections (each a convex ring), capped at both ends.
 * Each side is its own strip, so smooth shading stays smooth along a side and sharp across its edges.
 */
export function sweep(sections: V3[][]): MeshData {
  const centre = (ring: V3[]): V3 => {
    const c: V3 = [0, 0, 0];
    for (const p of ring) { c[0] += p[0] / ring.length; c[1] += p[1] / ring.length; c[2] += p[2] / ring.length; }
    return c;
  };
  const first = sections[0], last = sections[sections.length - 1];
  return ensureOutward(merge(
    ...first.map((_, j) => flip(loft(sections.map((r) => [r[j], r[(j + 1) % r.length]]), false))),
    loft([first, point(centre(first), first.length)]),
    loft([point(centre(last), last.length), last]),
  ));
}

// small vector helpers
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const normalize = (a: V3): V3 => scale(a, 1 / Math.hypot(...a));
/** A point at radius r, height y and angle th around the Y axis (x = r cos th, z = r sin th). */
export const polar = (r: number, y: number, th: number): V3 => [r * Math.cos(th), y, r * Math.sin(th)];
/** Unit vector in the direction of increasing angle at angle th. */
export const tangential = (th: number): V3 => [-Math.sin(th), 0, Math.cos(th)];
