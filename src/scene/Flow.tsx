import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ShaderMaterial, type Points } from 'three';
import { D } from '../geometry/dimensions';
import { prefersReducedMotion } from '../lib/motion';
import { ACCENT } from './materials';
import { runtime } from './runtime';

const COUNT = prefersReducedMotion ? 0 : 1400;

/** Positions are computed in the shader; the buffer only carries three random numbers per particle. */
function createFlowGeometry(count: number, random = Math.random) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aR', new BufferAttribute(new Float32Array(count * 3).map(() => random()), 3));
  return g;
}

/**
 * Fluid in the running gap, drawn as points. All motion is in the vertex shader:
 * each particle has three random numbers (aR) that set its speed, radius in the gap and which cut face it hugs.
 * In the bearing frame the removed quadrant spans 90..180 degrees, so particles sit just inside those two faces.
 */
export function Flow() {
  const ref = useRef<Points>(null);
  const dpr = useThree((s) => s.viewport.dpr);
  const height = useThree((s) => s.size.height);

  const geometry = useMemo(() => createFlowGeometry(COUNT), []);

  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uT: { value: 0 }, uOp: { value: 0 }, uPx: { value: 1 }, uCol: { value: new Color(ACCENT) } },
    vertexShader: /* glsl */ `
attribute vec3 aR;
uniform float uT, uPx;
varying float vA;
void main() {
  float u = fract(aR.x + uT * (0.06 + 0.06 * aR.y));
  float th = aR.z < 0.5 ? 1.5708 + 0.004 + 0.04 * aR.z : 3.1416 - 0.004 - 0.04 * (aR.z - 0.5);
  float r = ${(D.maleOD + 0.0005).toFixed(4)} + ${(D.gap - 0.001).toFixed(4)} * fract(aR.y * 7.31);
  vec3 p = vec3(r * cos(th), mix(-0.7, 0.7, u), r * sin(th));
  vA = sin(3.14159 * u) * (0.35 + 0.65 * aR.y);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * (1.0 + 1.4 * aR.y) * (1.6 / -mv.z);
}`,
    fragmentShader: /* glsl */ `
uniform float uOp;
uniform vec3 uCol;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(uCol, uOp * vA * smoothstep(0.5, 0.1, d));
  #include <colorspace_fragment>
}`,
  }), []);

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useEffect(() => { material.uniforms.uPx.value = (dpr * height) / 260; }, [material, dpr, height]);

  useFrame(({ clock }) => {
    material.uniforms.uT.value = clock.elapsedTime;
    material.uniforms.uOp.value = runtime.state.flow;
    ref.current!.visible = runtime.state.flow > 0.01;
  });

  return <points ref={ref} geometry={geometry} material={material} frustumCulled={false} />;
}
