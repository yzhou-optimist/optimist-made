import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Quaternion, Vector3, type Group, type Mesh } from 'three';
import { DRILL } from '../../geometry/drill';
import { rotorCentre } from '../../geometry/motor';
import { createDrillMaterials, type DrillMaterials } from '../materials';
import { runtime } from '../runtime';
import { createDrillGeometry, disposeDrillGeometry, type Lathe } from './geometry';
import { MudAnnulus, MudBore, MudMotor } from './Mud';
import { Well } from './Well';

const Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const lowerBall = new Vector3(), upperBall = new Vector3(), dir = new Vector3(), q = new Quaternion(), spin = new Quaternion();

/** A lathe part as meshes: body, outline, infiltrated layer, tiles. */
function Part({ part, body, m }: { part: Lathe; body: keyof DrillMaterials; m: DrillMaterials }) {
  return (
    <>
      <mesh geometry={part.body} material={m[body]} />
      <lineSegments geometry={part.edges} material={m.edges} frustumCulled={false} />
      {part.matrix && <mesh geometry={part.matrix} material={m.matrix} />}
      {part.tiles && <primitive object={part.tiles} />}
    </>
  );
}

/**
 * A steerable drilling motor, bit at the bottom, power section at the top. Scene graph (tool axis = local Y):
 *
 *   root (sway) > hole frame (turned so the tool lies along world X; the well and the annulus mud live here)
 *     > roll (the whole tool turns about its axis while rotating; still while sliding) = "lower" label node
 *       > mandrel (turns with the bit: journals, thrust rotor rings, lower joint socket) > bit
 *       > housing (still: bearing rings, thrust stator rings, stabilizer, bend collar)
 *       > joint shaft and its two balls (placed every frame between the mandrel and the rotor)
 *       > bend (tilted by the bend angle) > upper = "upper" label node
 *         > housing, stator liner, top sub
 *         > rotor (spins by θ while its axis circles the stator axis at -Nθ)
 */
export function Drill() {
  const m = useMemo(() => createDrillMaterials(), []);
  const g = useMemo(() => createDrillGeometry(m), [m]);
  useEffect(() => () => { disposeDrillGeometry(g); Object.values(m).forEach((x) => x.dispose()); }, [g, m]);

  const root = useRef<Group>(null);
  const roll = useRef<Group>(null);
  const mandrel = useRef<Group>(null);
  const bit = useRef<Group>(null);
  const upper = useRef<Group>(null);
  const rotor = useRef<Group>(null);
  const shaft = useRef<Mesh>(null);
  const balls = [useRef<Group>(null), useRef<Group>(null)];

  useEffect(() => {
    runtime.nodes.lower = roll.current ?? undefined;
    runtime.nodes.upper = upper.current ?? undefined;
    return () => { delete runtime.nodes.lower; delete runtime.nodes.upper; };
  }, []);

  useFrame(() => {
    const s = runtime.state, theta = runtime.turn, J = DRILL.joint;
    root.current!.rotation.y = runtime.drift;
    roll.current!.rotation.y = -runtime.roll;
    // three.js turns +angle the other way round: rotation.y = -θ turns the part by +θ in the geometry's convention
    mandrel.current!.rotation.y = -theta;
    // exploded view: the bit drops off its connection, the power section lifts off the transmission
    bit.current!.position.y = -s.pull * 0.5;
    upper.current!.position.y = s.pull;
    const [cx, cz] = rotorCentre(theta);
    rotor.current!.position.set(cx, 0, cz);
    rotor.current!.rotation.y = -theta;

    // the transmission shaft runs from the ball in the mandrel to the ball under the rotor, which wobbles with it
    lowerBall.set(0, J.lower, 0);
    upperBall.set(cx, J.upper, cz).applyAxisAngle(Z, DRILL.bend);
    dir.subVectors(upperBall, lowerBall);
    const length = dir.length();
    dir.divideScalar(length);
    shaft.current!.position.addVectors(lowerBall, upperBall).multiplyScalar(0.5);
    shaft.current!.quaternion.setFromUnitVectors(Y, dir);
    shaft.current!.scale.y = length;
    spin.setFromAxisAngle(Y, -theta);
    balls.forEach((ref, i) => {
      // each ball's +Y points away from the shaft, toward the socket that carries it
      ref.current!.position.copy(i === 0 ? lowerBall : upperBall);
      ref.current!.quaternion.copy(q.setFromUnitVectors(Y, i === 0 ? dir.clone().negate() : dir)).multiply(spin);
    });

    m.glow.opacity = 0.35 + 0.5 * s.rim;
  });

  return (
    <group ref={root}>
      <group rotation-z={-Math.PI / 2}>
        <Well />
        <MudAnnulus />
        <group ref={roll}>
          <group ref={mandrel}>
            <Part part={g.mandrel} body="chrome" m={m} />
            <group ref={bit}>
              <mesh geometry={g.bit.body} material={m.bitBody} />
              <lineSegments geometry={g.bit.edges} material={m.edges} frustumCulled={false} />
              <mesh geometry={g.bit.blades} material={m.blade} />
              <primitive object={g.bit.cutters} />
              <primitive object={g.bit.nozzles} />
              <primitive object={g.bit.jets} />
            </group>
          </group>
          <MudBore />
          <Part part={g.lower} body="housing" m={m} />
          <mesh geometry={g.lower.stabilizer} material={m.darkSteel} />
          <mesh geometry={g.glow.collar} material={m.glow} rotation-x={Math.PI / 2} />
          <mesh ref={shaft} geometry={g.shaft} material={m.darkSteel} />
          {g.balls.map((b, i) => (
            <group key={i} ref={balls[i]}>
              <Part part={b} body="chrome" m={m} />
            </group>
          ))}
          <group rotation-z={DRILL.bend}>
            <group ref={upper}>
              <mesh geometry={g.upper.body} material={m.housing} />
              <lineSegments geometry={g.upper.edges} material={m.edges} frustumCulled={false} />
              <mesh geometry={g.liner} material={m.liner} />
              <mesh geometry={g.glow.top} material={m.glow} rotation-x={Math.PI / 2} position-y={DRILL.motor.top - 0.08} />
              <mesh geometry={g.glow.sub} material={m.glow} rotation-x={Math.PI / 2} position-y={DRILL.topSub.bottom + 0.15} />
              <group ref={rotor}>
                <Part part={g.rotor} body="darkSteel" m={m} />
                <mesh geometry={g.rotor.lobes} material={m.chrome} />
              </group>
              <MudMotor lane={g.cavity} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
