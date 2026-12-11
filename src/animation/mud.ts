/**
 * Where a drop of drilling mud is, given how far along its trip it is (u = 0..1).
 * Mud is pumped down the string, through the power section (turning the rotor), down the bore of the mandrel,
 * out of the bit's nozzles, and back up the annulus between the tool and the hole wall, carrying cuttings.
 * Pure functions, so the paths can be tested; src/scene/drill/Mud.tsx moves the particles.
 */
import { DRILL } from '../geometry/drill';
import { MOTOR, STATOR_PITCH } from '../geometry/motor';

type P = [number, number, number];
const at = (r: number, y: number, th: number): P => [r * Math.cos(th), y, r * Math.sin(th)];

/**
 * Down one of the N + 1 helical cavities of the power section (upper frame).
 * `lobePeak` is the angle of the stator's deepest point, `peakRadius` its radius.
 */
export function motorPoint(u: number, lane: number, jitter: number, lobePeak: number, peakRadius: number): P {
  const { bottom, top } = DRILL.motor;
  const y = top - 0.05 - u * (top - bottom - 0.1);
  const th = lobePeak + (2 * Math.PI * lane) / (MOTOR.lobes + 1) + (2 * Math.PI * y) / STATOR_PITCH + (jitter - 0.5) * 0.12;
  return at(peakRadius - 0.018 - jitter * 0.012, y, th);
}

/** Down the mandrel bore to the bit (lower frame). */
export function borePoint(u: number, angle: number, jitter: number): P {
  const y = DRILL.mandrel.top - u * (DRILL.mandrel.top - (DRILL.mandrel.bottom - 0.45));
  return at(DRILL.mandrel.bore * 0.8 * Math.sqrt(jitter), y, angle);
}

/** Out across the bit face to the gauge, then up the annulus (lower frame). */
export function annulusPoint(u: number, angle: number, jitter: number): P {
  const out = 0.12;
  if (u < out) {
    const k = u / out;
    return at(0.22 + 0.42 * k, -5.12 + 0.06 * k * k, angle + k * 0.4);
  }
  const k = (u - out) / (1 - out);
  return at(0.6 + 0.06 * jitter, -5.06 + k * 5.3, angle + 0.4 + k * 2.2);
}
