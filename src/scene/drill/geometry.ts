import { BufferGeometry, CylinderGeometry, Group, InstancedMesh, Mesh, TorusGeometry } from 'three';
import {
  DRILL, buildBall, buildBit, buildLiner, buildLowerHousing, buildMandrel, buildRotor, buildUpperHousing, type Solid,
} from '../../geometry/drill';
import { merge } from '../../geometry/mesh';
import { statorProfile } from '../../geometry/motor';
import type { DrillMaterials } from '../materials';
import { createInstances, createTileMesh, disposeTileMesh, mergeAll, revolve, rings, toGeometry } from '../meshes';

/** A lathe-turned part: solid body, its outline, the infiltrated layer and its tiles. */
function lathe(s: Solid, m: DrillMaterials) {
  return {
    body: mergeAll(s.body, revolve),
    edges: mergeAll(s.body, rings),
    matrix: s.matrix.length ? mergeAll(s.matrix, revolve) : null,
    tiles: s.tiles.length ? createTileMesh(s.tiles, m.tiles) : null,
  };
}
export type Lathe = ReturnType<typeof lathe>;

/**
 * Every piece of geometry the drilling motor needs, built once when the act is first shown.
 * The stator is the slow part (about 0.15 s): its cavity is computed from the rotor's motion.
 */
export function createDrillGeometry(m: DrillMaterials) {
  const bit = buildBit(), B = DRILL.bit;
  const lower = buildLowerHousing();
  const rotor = buildRotor();
  const profile = statorProfile();
  const peak = profile.indexOf(Math.max(...profile));

  const glowRing = (radius: number) => new TorusGeometry(radius, 0.0045, 8, 180);
  const nozzle = new CylinderGeometry(0.026, 0.026, 0.014, 24);
  const jet = new CylinderGeometry(0.013, 0.013, 0.02, 16);

  return {
    bit: {
      body: mergeAll([bit.body], revolve),
      edges: mergeAll([bit.body], rings),
      blades: toGeometry(merge(...bit.blades)),
      cutters: createInstances(bit.cutters, new CylinderGeometry(B.cutter / 2, B.cutter / 2, B.cutterLength, 24), m.cutter),
      nozzles: createInstances(bit.nozzles, nozzle, m.darkSteel),
      jets: createInstances(bit.nozzles, jet, m.glow),
    },
    mandrel: lathe(buildMandrel(), m),
    lower: { ...lathe(lower, m), stabilizer: toGeometry(merge(...lower.blades)) },
    balls: [lathe(buildBall(), m), lathe(buildBall(), m)],
    shaft: new CylinderGeometry(DRILL.joint.shaft, DRILL.joint.shaft, 1, 40, 1),
    upper: { body: mergeAll(buildUpperHousing(), revolve), edges: mergeAll(buildUpperHousing(), rings) },
    liner: toGeometry(buildLiner(profile)),
    rotor: { ...lathe(rotor, m), lobes: toGeometry(rotor.lobes) },
    glow: { collar: glowRing(DRILL.collar.radius + 0.004), top: glowRing(0.504), sub: glowRing(0.464) },
    /** deepest point of the stator cavity at y = 0: where the mud lanes start */
    cavity: { angle: (peak / profile.length) * Math.PI * 2, radius: profile[peak] },
  };
}
export type DrillGeometry = ReturnType<typeof createDrillGeometry>;

export function disposeDrillGeometry(g: DrillGeometry) {
  const walk = (v: unknown): void => {
    if (v instanceof BufferGeometry) v.dispose();
    else if (v instanceof Group) disposeTileMesh(v);
    else if (v instanceof Mesh) { v.geometry.dispose(); if (v instanceof InstancedMesh) v.dispose(); }
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(g);
}
