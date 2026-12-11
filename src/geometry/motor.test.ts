import { describe, expect, it } from 'vitest';
import { signedVolume } from './mesh';
import { MOTOR, rotorCentre, rotorMesh, rotorRadius, statorProfile, linerMesh } from './motor';

const profile = statorProfile();
const statorAt = (angle: number) => {
  const n = profile.length;
  const k = ((Math.round((angle / (2 * Math.PI)) * n) % n) + n) % n;
  return profile[k];
};

describe('power section', () => {
  it('the computed stator has one more lobe than the rotor', () => {
    let peaks = 0;
    for (let i = 0; i < profile.length; i++) {
      const prev = profile[(i - 1 + profile.length) % profile.length], next = profile[(i + 1) % profile.length];
      if (profile[i] >= prev && profile[i] > next) peaks++;
    }
    expect(peaks).toBe(MOTOR.lobes + 1);
  });

  it('the rotor stays inside the stator, and touches it, at every point of its turn', () => {
    for (let s = 0; s < 37; s++) {
      const theta = (s / 37) * Math.PI * 2;
      const [cx, cz] = rotorCentre(theta);
      let closest = Infinity;
      for (let k = 0; k < 360; k++) {
        const phi = (k / 360) * Math.PI * 2, r = rotorRadius(phi);
        const x = cx + r * Math.cos(phi + theta), z = cz + r * Math.sin(phi + theta);
        const gap = statorAt(Math.atan2(z, x)) - Math.hypot(x, z);
        expect(gap).toBeGreaterThan(-0.002);
        closest = Math.min(closest, gap);
      }
      expect(closest).toBeLessThan(0.005);
    }
  });

  it('rotor and liner are closed solids facing outward, with the right volume', () => {
    const rotor = rotorMesh(0, 2);
    const area = Math.PI * (MOTOR.mean ** 2 + MOTOR.amp ** 2 / 2);
    expect(signedVolume(rotor)).toBeCloseTo(area * 2, 2);
    expect(signedVolume(linerMesh(0, 2, 0.36, profile))).toBeGreaterThan(0);
  });
});
