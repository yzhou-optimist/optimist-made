import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, type Mesh } from 'three';
import { ACCENT } from './materials';
import { runtime } from './runtime';

/** Faint floor grid that fades out with distance. */
export function Grid() {
  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uOp: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
uniform float uOp;
varying vec2 vP;
void main() {
  vec2 g = abs(fract(vP / 0.25 - 0.5) - 0.5) / fwidth(vP / 0.25);
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  float fade = smoothstep(7.0, 1.0, length(vP));
  gl_FragColor = vec4(vec3(1.0), line * fade * 0.05 * uOp);
}`,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => { material.uniforms.uOp.value = runtime.grid.opacity; });
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-0.95} material={material}>
      <planeGeometry args={[40, 40]} />
    </mesh>
  );
}

/** The glowing sheet that sweeps along the axis when parts are revealed or swapped. */
export function ScanSheet() {
  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uOp: { value: 0 }, uCol: { value: new Color(ACCENT) } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
uniform float uOp;
uniform vec3 uCol;
varying vec2 vU;
void main() {
  vec2 d = abs(vU - 0.5) * 2.0;
  float a = pow(1.0 - d.y, 1.6) * pow(1.0 - d.x, 2.5);
  gl_FragColor = vec4(uCol, uOp * 0.22 * a);
  #include <colorspace_fragment>
}`,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    material.uniforms.uOp.value = runtime.sheet.opacity;
    ref.current!.position.x = runtime.sheet.x;
    ref.current!.scale.setScalar(runtime.sheet.scale);
    ref.current!.visible = runtime.sheet.opacity > 0.001;
  });
  return (
    <mesh ref={ref} rotation-y={Math.PI / 2} material={material}>
      <planeGeometry args={[2.6, 3.0]} />
    </mesh>
  );
}

export function Backdrop({ grid = true }: { grid?: boolean }) {
  return (
    <>
      {grid && <Grid />}
      <ScanSheet />
    </>
  );
}
