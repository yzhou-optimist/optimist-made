import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { TorusGeometry, type Group, type Mesh } from 'three';
import { D } from '../geometry/dimensions';
import { useShow } from '../state/store';
import { Flow } from './Flow';
import { createMaterials } from './materials';
import { createLayoutGeometry, createTileMesh, disposeLayoutGeometry, disposeTileMesh } from './meshes';
import { runtime } from './runtime';

/**
 * The model. Scene graph:
 *   root (slow sway) > bearing (turned so the axis lies along world X) > male (spins) + female (slides off)
 * Geometry is rebuilt when the layout changes; materials are made once and shared.
 */
export function Bearing() {
  const layout = useShow((s) => s.builtLayout);
  const materials = useMemo(() => createMaterials(), []);
  const geo = useMemo(() => createLayoutGeometry(layout), [layout]);
  const tiles = useMemo(
    () => ({ male: createTileMesh(geo.maleTiles, materials.maleTiles), female: createTileMesh(geo.femaleTiles, materials.femaleTiles) }),
    [geo, materials],
  );
  const orbitTiles = useMemo(() => geo.orbits.map((o) => createTileMesh(o.tiles, materials.femaleTiles)), [geo, materials]);
  const grindRing = useMemo(() => new TorusGeometry(D.maleOD + 0.004, 0.005, 8, 160), []);

  useEffect(() => () => {
    disposeLayoutGeometry(geo);
    disposeTileMesh(tiles.male);
    disposeTileMesh(tiles.female);
  }, [geo, tiles]);
  useEffect(() => () => orbitTiles.forEach(disposeTileMesh), [orbitTiles]);
  useEffect(() => () => { Object.values(materials).forEach((m) => m.dispose()); grindRing.dispose(); }, [materials, grindRing]);

  const root = useRef<Group>(null);
  const male = useRef<Group>(null);
  const female = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const spinners = useRef<(Group | null)[]>([]);

  useEffect(() => {
    runtime.nodes.male = male.current ?? undefined;
    runtime.nodes.female = female.current ?? undefined;
    return () => { delete runtime.nodes.male; delete runtime.nodes.female; };
  }, []);

  useFrame((_, delta) => {
    const s = runtime.state;
    root.current!.rotation.y = runtime.drift;
    female.current!.position.y = s.pull;
    const dt = Math.min(delta, 0.05);
    male.current!.rotation.y += s.spin * dt;
    // free parts keep tumbling slowly even when nothing spins
    geo.orbits.forEach((o, i) => { const g = spinners.current[i]; if (g) g.rotation.y += (0.25 + s.spin) * o.rate * dt; });
    ring.current!.position.y = runtime.grind.y;
    materials.grind.opacity = runtime.grind.opacity;
  });

  return (
    <group ref={root}>
      <group rotation-z={-Math.PI / 2}>
        <group ref={male}>
          <mesh geometry={geo.maleBody} material={materials.maleSteel} />
          <lineSegments geometry={geo.maleEdges} material={materials.edges} frustumCulled={false} />
          <mesh geometry={geo.maleMatrix} material={materials.maleMatrix} />
          <primitive object={tiles.male} />
          {geo.grooveFloor && <mesh geometry={geo.grooveFloor} material={materials.grooveFloor} />}
          <mesh ref={ring} geometry={grindRing} material={materials.grind} rotation-x={Math.PI / 2} />
        </group>
        <group ref={female}>
          <mesh geometry={geo.femaleBody} material={materials.femaleSteel} />
          <lineSegments geometry={geo.femaleEdges} material={materials.edges} frustumCulled={false} />
          <mesh geometry={geo.femaleMatrix} material={materials.femaleMatrix} />
          <primitive object={tiles.female} />
        </group>
        {geo.orbits.map((o, i) => (
          <group key={i} rotation={o.axis}>
            <group ref={(el) => { spinners.current[i] = el; }}>
              <group rotation={o.tilt}>
                <mesh geometry={o.body} material={materials.femaleSteel} />
                <lineSegments geometry={o.edges} material={materials.edges} frustumCulled={false} />
                <mesh geometry={o.matrix} material={materials.femaleMatrix} />
                <primitive object={orbitTiles[i]} />
              </group>
            </group>
          </group>
        ))}
        <Flow />
      </group>
    </group>
  );
}
