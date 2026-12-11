import { loft, merge, flip, ensureOutward, point, polar, type MeshData, type V3 } from './mesh';

/**
 * Power section: a helical rotor with N lobes inside a stator cavity with N + 1 lobes.
 * Mud pushed through the cavities between them turns the rotor (a positive displacement motor).
 *
 * The rotor does two things at once: it spins about its own axis by an angle θ, and that axis circles the stator
 * axis at a small eccentricity, at -N θ (N times faster, the other way). Here the stator cavity is not drawn by hand:
 * it is computed as the outline of everywhere the rotor goes, so the two always fit exactly.
 */
export const MOTOR = {
  lobes: 6,
  /** mean rotor radius */
  mean: 0.175,
  /** lobe height */
  amp: 0.024,
  /** distance between the rotor axis and the stator axis */
  ecc: 0.024,
  /** axial length of one full turn of the rotor helix */
  pitch: 1.15,
  /** points around a cross-section; divisible by both lobe counts */
  samples: 252,
} as const;

/** The stator helix is longer in proportion to its extra lobe; that keeps every slice in step. */
export const STATOR_PITCH = (MOTOR.pitch * (MOTOR.lobes + 1)) / MOTOR.lobes;

export const rotorRadius = (phi: number) => MOTOR.mean + MOTOR.amp * Math.cos(MOTOR.lobes * phi);

/** Where the rotor axis is when the rotor has turned by theta. Returned as [x, z]. */
export function rotorCentre(theta: number): [number, number] {
  const a = -MOTOR.lobes * theta;
  return [MOTOR.ecc * Math.cos(a), MOTOR.ecc * Math.sin(a)];
}

/**
 * Stator cavity radius at `samples` evenly spaced angles: the farthest any part of the rotor reaches in that
 * direction over a full turn. Plus a hair of clearance so the surfaces do not z-fight.
 */
export function statorProfile(samples: number = MOTOR.samples, turns = 720, rotorPoints = 1440, clearance = 0.0015): number[] {
  const out = new Array<number>(samples).fill(0);
  for (let s = 0; s < turns; s++) {
    const theta = (s / turns) * Math.PI * 2;
    const [cx, cz] = rotorCentre(theta);
    for (let k = 0; k < rotorPoints; k++) {
      const phi = (k / rotorPoints) * Math.PI * 2;
      const r = rotorRadius(phi);
      const x = cx + r * Math.cos(phi + theta), z = cz + r * Math.sin(phi + theta);
      const bin = ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * samples) % samples) + samples) % samples;
      out[bin] = Math.max(out[bin], Math.hypot(x, z));
    }
  }
  return out.map((r) => r + clearance);
}

const rings = (y0: number, y1: number, pitch: number, radius: (k: number) => number, extra?: number) => {
  const steps = Math.ceil(((y1 - y0) / pitch) * 44);
  const out: V3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps;
    const twist = (2 * Math.PI * y) / pitch;
    out.push(Array.from({ length: MOTOR.samples }, (_, k) => polar(extra ?? radius(k), y, (2 * Math.PI * k) / MOTOR.samples + twist)));
  }
  return out;
};

/** The rotor between y0 and y1, in its own frame (its axis is the Y axis). */
export function rotorMesh(y0: number, y1: number): MeshData {
  const side = rings(y0, y1, MOTOR.pitch, (k) => rotorRadius((2 * Math.PI * k) / MOTOR.samples));
  const n = MOTOR.samples;
  return ensureOutward(merge(
    flip(loft(side)),
    loft([side[0], point([0, y0, 0], n)]),
    loft([point([0, y1, 0], n), side[side.length - 1]]),
  ));
}

/** The stator liner: from the lobed cavity out to `outer`, between y0 and y1. */
export function linerMesh(y0: number, y1: number, outer: number, profile = statorProfile()): MeshData {
  const inner = rings(y0, y1, STATOR_PITCH, (k) => profile[k]);
  const out = rings(y0, y1, STATOR_PITCH, () => outer, outer);
  const last = inner.length - 1;
  return ensureOutward(merge(
    flip(loft(out)),
    loft(inner),
    loft([out[0], inner[0]]),
    loft([inner[last], out[last]]),
  ));
}
