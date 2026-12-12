import {
  BufferAttribute, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Matrix4,
  Mesh, Vector2, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE } from '../geometry/dimensions';
import type { MeshData } from '../geometry/mesh';
import { buildLayout, type LayoutId, type Loop } from '../geometry/profiles';
import type { Tile, TilePlacement } from '../geometry/tiles';
import { runtime } from './runtime';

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

/**
 * Every tile of one part as plain arrays: one prism per tile, running face plus side walls (the bottom is buried in
 * the matrix and never drawn). Faces and walls get separate index lists: a rhomb's face is 2 triangles, its walls 8,
 * and the walls are only ever seen where the section cuts a tile. Each vertex also carries its tile's centre and
 * build order (aTile) and the tile's normal and shade (aUp), so the shader can drop tiles in one by one and cut them
 * in section without any per-tile draw call or matrix.
 */
export function tileBuffers(tiles: Tile[], random = Math.random) {
  let vertices = 0, faces = 0, walls = 0;
  for (const t of tiles) { vertices += 5 * t.corners.length; faces += t.corners.length - 2; walls += 2 * t.corners.length; }
  const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3);
  const tile = new Float32Array(vertices * 4), up = new Float32Array(vertices * 4);
  const faceIndex = new Uint32Array(faces * 3), wallIndex = new Uint32Array(walls * 3);
  let v = 0, f = 0, w = 0;
  const n = new Vector3(), d = new Vector3(), side = new Vector3(), a = new Vector3(), b = new Vector3();

  for (const t of tiles) {
    n.fromArray(t.normal);
    // corners counter-clockwise seen from outside the running face (mirrored or flipped charts arrive reversed)
    let corners = t.corners;
    a.set(0, 0, 0);
    corners.forEach((c, i) => { const q = corners[(i + 1) % corners.length]; a.x += (c[1] - q[1]) * (c[2] + q[2]); a.y += (c[2] - q[2]) * (c[0] + q[0]); a.z += (c[0] - q[0]) * (c[1] + q[1]); });
    if (a.dot(n) < 0) corners = [...corners].reverse();
    const order = Math.min(1, t.order * 0.75 + random() * 0.25), shade = t.thin ? 0.78 : 1;
    const put = (p: Vector3, nx: Vector3) => {
      position.set([p.x, p.y, p.z], v * 3);
      normal.set([nx.x, nx.y, nx.z], v * 3);
      tile.set([t.position[0], t.position[1], t.position[2], order], v * 4);
      up.set([n.x, n.y, n.z, shade], v * 4);
      return v++;
    };
    // running face: a fan
    const top = corners.map((c) => put(a.fromArray(c), n));
    for (let i = 1; i < top.length - 1; i++) faceIndex.set([top[0], top[i], top[i + 1]], (f++) * 3);
    // side walls, each with its own flat normal
    for (let i = 0; i < corners.length; i++) {
      a.fromArray(corners[i]); b.fromArray(corners[(i + 1) % corners.length]);
      side.crossVectors(d.subVectors(b, a), n).normalize();
      const c0 = put(a, side), c1 = put(b, side);
      const b0 = put(a.addScaledVector(n, -TILE.thickness), side), b1 = put(b.addScaledVector(n, -TILE.thickness), side);
      wallIndex.set([c0, b0, b1, c0, b1, c1], w * 3);
      w += 2;
    }
  }
  return { position, normal, tile, up, faceIndex, wallIndex, faces, walls };
}

/**
 * All tiles of one part as two static meshes sharing one vertex buffer: running faces (always drawn) and side walls
 * (drawn only while the section is open; see Director). One draw call each, no instancing.
 */
export function createTileMesh(tiles: Tile[], material: Material, random = Math.random): Group {
  const t = tileBuffers(tiles, random);
  const attributes = {
    position: new BufferAttribute(t.position, 3), normal: new BufferAttribute(t.normal, 3),
    aTile: new BufferAttribute(t.tile, 4), aUp: new BufferAttribute(t.up, 4),
  };
  const part = (index: Uint32Array) => {
    const geometry = new BufferGeometry();
    for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(new BufferAttribute(index, 1));
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false; // tiles move in the vertex shader during the build, so three.js cannot know their bounds
    return mesh;
  };
  const group = new Group(), walls = part(t.wallIndex);
  group.add(part(t.faceIndex), walls);
  walls.visible = false;
  runtime.tileWalls.add(walls);
  walls.geometry.addEventListener('dispose', () => runtime.tileWalls.delete(walls));
  return group;
}

/** Free a tile group made by createTileMesh. */
export const disposeTileMesh = (group: Group) => group.children.forEach((m) => (m as Mesh).geometry.dispose());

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
