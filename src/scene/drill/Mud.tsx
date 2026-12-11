import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ShaderMaterial, type Points } from 'three';
import { annulusPoint, borePoint, motorPoint } from '../../animation/mud';
import { MOTOR } from '../../geometry/motor';
import { prefersReducedMotion } from '../../lib/motion';
import { ACCENT } from '../materials';
import { runtime } from '../runtime';

type Place = (u: number, seed: [number, number, number], i: number) => [number, number, number];

/** How far along its trip every particle is: tied to the motor, so the mud stops when the motor does. */
const clock = (speed: number) => runtime.turn * speed + performance.now() * 0.00002;

/** Buffers for `n` particles, and three random numbers per particle (speed, lane or angle, brightness). */
function createStream(n: number, random = Math.random) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  geometry.setAttribute('aA', new BufferAttribute(new Float32Array(n), 1));
  return { geometry, seeds: Array.from({ length: n }, () => [random(), random(), random()] as [number, number, number]) };
}

/**
 * A stream of glowing particles. Each particle has three random numbers; `place` turns its progress u (0..1)
 * into a position. Positions are written on the CPU every frame (a few hundred points, cheap), so the paths stay
 * in plain, tested TypeScript (src/animation/mud.ts) instead of shader code.
 */
function Stream({ count, speed, place, size = 1, clip = false }: { count: number; speed: number; place: Place; size?: number; clip?: boolean }) {
  const ref = useRef<Points>(null);
  const dpr = useThree((s) => s.viewport.dpr);
  const height = useThree((s) => s.size.height);
  const n = prefersReducedMotion ? 0 : count;

  const { geometry, seeds } = useMemo(() => createStream(n), [n]);

  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    // inside the tool, particles in the cut-away quarter would float over the section; clip them with it
    clipping: clip, clippingPlanes: clip ? runtime.cutPlanes : null, clipIntersection: true,
    uniforms: { uOp: { value: 0 }, uPx: { value: 1 }, uCol: { value: new Color(ACCENT) } },
    vertexShader: /* glsl */ `
#include <clipping_planes_pars_vertex>
attribute float aA;
uniform float uPx;
varying float vA;
void main() {
  vA = aA;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = uPx * (0.6 + aA) * (4.0 / -mvPosition.z);
}`,
    fragmentShader: /* glsl */ `
#include <clipping_planes_pars_fragment>
uniform float uOp;
uniform vec3 uCol;
varying float vA;
void main() {
  #include <clipping_planes_fragment>
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(uCol, uOp * vA * smoothstep(0.5, 0.05, d));
  #include <colorspace_fragment>
}`,
  }), [clip]);

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useEffect(() => { material.uniforms.uPx.value = (dpr * height * size) / 260; }, [material, dpr, height, size]);

  useFrame(() => {
    const flow = runtime.state.flow;
    ref.current!.visible = flow > 0.01 && n > 0;
    if (!ref.current!.visible) return;
    material.uniforms.uOp.value = flow;
    const pos = geometry.attributes.position as BufferAttribute, alpha = geometry.attributes.aA as BufferAttribute;
    const t = clock(speed);
    for (let i = 0; i < n; i++) {
      const s = seeds[i];
      const u = (s[0] + t * (0.85 + 0.3 * s[1])) % 1;
      const [x, y, z] = place(u, s, i);
      pos.setXYZ(i, x, y, z);
      // fade in and out at the ends of the trip
      alpha.setX(i, Math.min(1, u * 12, (1 - u) * 12) * (0.45 + 0.55 * s[2]));
    }
    pos.needsUpdate = alpha.needsUpdate = true;
  });

  return <points ref={ref} geometry={geometry} material={material} frustumCulled={false} />;
}

/** Down the helical cavities of the power section, one lane per stator lobe (upper frame). */
export function MudMotor({ lane }: { lane: { angle: number; radius: number } }) {
  const place: Place = (u, s, i) => motorPoint(u, i % (MOTOR.lobes + 1), s[1], lane.angle, lane.radius);
  return <Stream count={420} speed={0.022} place={place} size={0.8} clip />;
}

/** Down the mandrel bore to the bit (lower frame). */
export function MudBore() {
  const place: Place = (u, s) => borePoint(u, s[1] * Math.PI * 2 + u * 3, s[2]);
  return <Stream count={160} speed={0.035} place={place} size={0.8} clip />;
}

/** Out of the nozzles, across the bit face and back up between the tool and the hole wall (hole frame). */
export function MudAnnulus() {
  const place: Place = (u, s) => annulusPoint(u, s[1] * Math.PI * 2, s[2]);
  return <Stream count={620} speed={0.03} place={place} />;
}
