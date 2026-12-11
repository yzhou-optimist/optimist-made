/**
 * Steering, in the hole frame (tool axis on Y, bit at the bottom).
 *
 * Sliding: the drill string does not turn, only the motor turns the bit. The bend keeps pointing one way
 * (the toolface), so the hole curves that way at a steady rate (the dogleg).
 * Rotating: the whole string turns as well, the bend points every way in turn, and the hole goes straight.
 */
import { DRILL } from '../geometry/drill';

/** Curvature of the predicted path while sliding, per scene unit (exaggerated, like the bend). */
export const DOGLEG = 0.17;
/** Length of the predicted path ahead of the bit. */
export const AHEAD = 4.6;
/** Where the predicted path starts: just below the bit. */
export const BIT_TIP = -5.22;

/**
 * Distance travelled along a circular arc of curvature k, as [sideways, forward].
 * k = 0 is a straight line.
 */
export function arcStep(distance: number, k: number): [side: number, forward: number] {
  if (Math.abs(k) < 1e-6) return [0, distance];
  return [(1 - Math.cos(k * distance)) / k, Math.sin(k * distance) / k];
}

/**
 * Predicted path ahead of the bit: `samples` points as [x, y, z].
 * `rotary` blends from sliding (0, curved) to rotating (1, straight); `toolface` is the bend direction, radians.
 */
export function predictedPath(samples: number, rotary: number, toolface: number): [number, number, number][] {
  const k = DOGLEG * (1 - rotary);
  return Array.from({ length: samples }, (_, i) => {
    const [side, forward] = arcStep((i / (samples - 1)) * AHEAD, k);
    return [side * Math.cos(toolface), BIT_TIP - forward, side * Math.sin(toolface)];
  });
}

/**
 * Bend direction for a given roll of the tool. The upper housing tips toward -X in the lower frame,
 * which points the bit, and so the new hole, toward -X as well. Roll turns that around the axis.
 */
export const toolfaceFor = (roll: number) => Math.PI + roll;

/**
 * The hole behind the tool, up to the surface: straight up past the top sub, a build curve, then vertical.
 * Returned in the hole frame; "up to the surface" is -X here, which the scene turns into world +Y.
 */
export function wellPath(samples: number): [number, number, number][] {
  const start = DRILL.topSub.top + 0.6, radius = 4, vertical = 3;
  const curve = (Math.PI / 2) * radius, total = curve + vertical;
  return Array.from({ length: samples }, (_, i) => {
    const d = (i / (samples - 1)) * total;
    if (d <= curve) {
      const [side, forward] = arcStep(d, 1 / radius);
      return [-side, start + forward, 0];
    }
    return [-(radius + (d - curve)), start + radius, 0];
  });
}
