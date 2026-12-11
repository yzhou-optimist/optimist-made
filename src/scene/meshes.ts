import {
  BufferGeometry, CylinderGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, LatheGeometry,
  Matrix4, Vector2, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE, TILE_CIRCUMRADIUS } from '../geometry/dimensions';
import type { MeshData } from '../geometry/mesh';
import { buildLayout, type LayoutId, type Loop } from '../geometry/profiles';
import type { TilePlacement } from '../geometry/tiles';

const SEGMENTS = 128;

/** A vertex where the outline turns by more than this is a corner; gentler turns are part of a curve. */
const CORNER = (20 * Math.PI) / 180;

/** Indices of the loop's corners. */
export function corners(loop: Loop): number[] {
  const n = loop.length;
  return loop.flatMap((p, i) => {
    const a = loop[(i - 1 + n) % n], b = loop[(i + 1) % n];
    const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    const turn = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy)))));
    return turn > CORNER ? [i] : [];
  });
}

/**
 * Revolve a closed (r, y) loop around the Y axis. The outline is cut at its corners and each run between two
 * corners becomes one lathe: corners stay sharp, curves (like a ball) shade smoothly.
 */
export function revolve(loop: Loop): BufferGeometry {
  const cs = corners(loop), n = loop.length;
  const parts = cs.map((start, k) => {
    const end = cs[(k + 1) % cs.length];
    const run: Vector2[] = [];
    for (let i = start; ; i = (i + 1) % n) {
      run.push(new Vector2(loop[i][0], loop[i][1]));
      if (i === end && run.length > 1) break;
    }
    return new LatheGeometry(run, SEGMENTS);
  });
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Circles at every corner of the loop: the outline drawing of a revolved part. */
export function rings(loop: Loop): BufferGeometry {
  const p: number[] = [];
  const seen = new Set<string>();
  for (const [r, y] of corners(loop).map((i) => loop[i])) {
    const key = `${r.toFixed(4)},${y.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (let i = 0; i < SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2, b = ((i + 1) / SEGMENTS) * Math.PI * 2;
      p.push(r * Math.cos(a), y, r * Math.sin(a), r * Math.cos(b), y, r * Math.sin(b));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  return g;
}

export const mergeAll = (loops: Loop[], fn: (l: Loop) => BufferGeometry) => {
  const parts = loops.map(fn);
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
};

/** One hexagonal prism, shared shape for every tile. */
const tileShape = new CylinderGeometry(TILE_CIRCUMRADIUS, TILE_CIRCUMRADIUS, TILE.thickness, 6, 1);

/**
 * All tiles of one part as a single InstancedMesh: one draw call for hundreds of tiles.
 * aOrder (0..1) says when each tile drops in during the build sequence; a little randomness keeps it organic.
 */
export function createTileMesh(tiles: TilePlacement[], material: Material, random = Math.random): InstancedMesh {
  const geometry = tileShape.clone();
  const order = new Float32Array(tiles.length);
  const mesh = new InstancedMesh(geometry, material, tiles.length);
  const m = new Matrix4(), t = new Vector3(), n = new Vector3(), z = new Vector3(), p = new Vector3();
  tiles.forEach((tile, i) => {
    t.fromArray(tile.tangent); n.fromArray(tile.normal); z.crossVectors(t, n);
    // the prism's axis (local Y) points out of the running face
    m.makeBasis(t, n, z).setPosition(p.fromArray(tile.position));
    mesh.setMatrixAt(i, m);
    order[i] = Math.min(1, tile.order * 0.75 + random() * 0.25);
  });
  geometry.setAttribute('aOrder', new InstancedBufferAttribute(order, 1));
  mesh.frustumCulled = false; // tiles move in the vertex shader, so three.js cannot know their bounds
  return mesh;
}

/** A plain triangle mesh as three.js geometry. `flat` gives hard edges (blades), otherwise shading is smooth. */
export function toGeometry(m: MeshData, flat = false): BufferGeometry {
  let g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(m.positions, 3));
  g.setIndex(m.indices);
  if (flat) { const f = g.toNonIndexed(); g.dispose(); g = f; }
  g.computeVertexNormals();
  return g;
}

/** Any repeated part (cutters, nozzles) as one InstancedMesh, oriented like tiles: local Y along `normal`. */
export function createInstances(items: TilePlacement[], shape: BufferGeometry, material: Material): InstancedMesh {
  const mesh = new InstancedMesh(shape, material, items.length);
  const m = new Matrix4(), t = new Vector3(), n = new Vector3(), z = new Vector3(), p = new Vector3();
  items.forEach((it, i) => {
    t.fromArray(it.tangent); n.fromArray(it.normal); z.crossVectors(t, n);
    mesh.setMatrixAt(i, m.makeBasis(t, n, z).setPosition(p.fromArray(it.position)));
  });
  return mesh;
}

/** Geometry for one layout. Built when the layout is chosen; disposed when it is replaced. */
export function createLayoutGeometry(id: LayoutId) {
  const l = buildLayout(id);
  return {
    maleBody: mergeAll(l.maleBody, revolve),
    maleEdges: mergeAll(l.maleBody, rings),
    maleMatrix: mergeAll(l.maleMatrix, revolve),
    maleTiles: l.maleTiles,
    femaleBody: mergeAll(l.femaleBody, revolve),
    femaleEdges: mergeAll(l.femaleBody, rings),
    femaleMatrix: mergeAll(l.femaleMatrix, revolve),
    femaleTiles: l.femaleTiles,
    orbits: (l.orbits ?? []).map((o) => ({
      body: mergeAll(o.body, revolve),
      edges: mergeAll(o.body, rings),
      matrix: mergeAll(o.matrix, revolve),
      tiles: o.tiles,
      axis: o.axis,
      tilt: o.tilt,
      rate: o.rate,
    })),
    grooveFloor: l.grooveFloor
      ? new CylinderGeometry(l.grooveFloor.radius, l.grooveFloor.radius, l.grooveFloor.y1 - l.grooveFloor.y0, SEGMENTS, 1, true)
      : null,
  };
}
export type LayoutGeometry = ReturnType<typeof createLayoutGeometry>;

export function disposeLayoutGeometry(g: LayoutGeometry) {
  for (const v of Object.values(g)) if (v instanceof BufferGeometry) v.dispose();
  for (const o of g.orbits) [o.body, o.edges, o.matrix].forEach((x) => x.dispose());
}
