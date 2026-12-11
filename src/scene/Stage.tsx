import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { NeutralToneMapping, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useShow } from '../state/store';
import { Backdrop } from './Backdrop';
import { Bearing } from './Bearing';
import { Director } from './Director';
import { Drill } from './drill/Drill';
import { LabelProjector } from './LabelProjector';

/** Soft studio reflections, generated in the browser (no HDR file to download). */
function StudioLighting() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.8;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return (
    <>
      <directionalLight color={0xfff6ee} intensity={2.2} position={[-3, 5, 4]} />
      <directionalLight color={0xbcd8ff} intensity={1.6} position={[4, 1.5, -4]} />
      <hemisphereLight args={[0xdfe8f2, 0x0b0c0e, 0.35]} />
    </>
  );
}

export function Stage() {
  const markUserMoved = useShow((s) => s.markUserMoved);
  const act = useShow((s) => s.builtAct);
  return (
    <Canvas
      className="stage"
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
      tabIndex={0}
      aria-label={act === 'bearing'
        ? '3D view of a radial bearing with an infiltrated carbide wear surface. Drag to orbit, scroll to zoom.'
        : '3D view of a steerable drilling motor, from the bit to the power section. Drag to orbit, scroll to zoom.'}
      camera={{ fov: 30, near: 0.02, far: 80, position: [-1.6, 1.5, 4.8] }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping, toneMappingExposure: 1.05, localClippingEnabled: true }}
    >
      <StudioLighting />
      <Director />
      {act === 'bearing' ? <Bearing /> : <Drill />}
      <Backdrop grid={act === 'bearing'} />
      <LabelProjector />
      <OrbitControls makeDefault enableDamping dampingFactor={0.07} minDistance={0.3} maxDistance={40} enablePan={false} onStart={markUserMoved} />
    </Canvas>
  );
}
