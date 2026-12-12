import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Matrix4, Plane, Vector3, type PerspectiveCamera } from 'three';
import { VIEWS, type ActId, type Targets } from '../content/views';
import { damp, easeInOutCubic, introAt, morphAt, processAt, smoothstep } from '../animation/timeline';
import { prefersReducedMotion } from '../lib/motion';
import { useShow } from '../state/store';
import { frameScale, viewOffset } from './framing';
import { runtime } from './runtime';

/** The scan sheet sweeps along world x over this range, per act; `sheet` sizes the sheet to the model. */
const SWEEP: Record<ActId, { start: number; end: number; sheet: number }> = {
  bearing: { start: -1.4, end: 1.4, sheet: 1 },
  drilling: { start: -5.6, end: 6.2, sheet: 1.7 },
};
const KEYS = ['pull', 'cut', 'spin', 'rim', 'flow', 'edges', 'rotary', 'path'] as const satisfies readonly (keyof Targets)[];
/** Section planes in the model's own frame; they keep the cut aligned with the model as it sways. */
const CUT_BASE = [new Plane(new Vector3(0, -1, 0), 0), new Plane(new Vector3(0, 0, -1), 0)];

interface Tween { t: number; duration: number; p0: Vector3; p1: Vector3; q0: Vector3; q1: Vector3 }

/**
 * Renders nothing. Once per frame, before anything draws, it:
 *  - plays the timelines (intro, build sequence, layout morph) and writes the results to `runtime`
 *  - eases runtime.state toward the store's targets
 *  - moves the camera between views
 *  - updates the section planes
 * React effects only *start* things here (a counter in the store goes up); the frame loop does the rest.
 */
export function Director() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  // set by <OrbitControls makeDefault />; only its target (the point the camera orbits) is used here
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3 } | null;
  const introRun = useShow((s) => s.introRun);
  const processRun = useShow((s) => s.process.run);
  const cameraRun = useShow((s) => s.cameraMove.run);
  const snapRun = useShow((s) => s.snapRun);

  const clock = useRef({
    intro: null as number | null,
    /** frames since the intro was requested; the first frame compiles every shader and can take a while */
    introFrames: 0,
    introHandedOff: false,
    process: null as number | null,
    morph: null as number | null,
    pending: { intro: false, camera: false, snap: false },
    size: { w: 0, h: 0 },
    tween: { t: 1, duration: 1, p0: new Vector3(), p1: new Vector3(), q0: new Vector3(), q1: new Vector3() } as Tween,
    rootMatrix: new Matrix4(),
  });

  useEffect(() => { if (introRun > 0) clock.current.pending.intro = true; }, [introRun]);
  useEffect(() => { if (cameraRun > 0) clock.current.pending.camera = true; }, [cameraRun]);
  useEffect(() => { if (snapRun > 0) clock.current.pending.snap = true; }, [snapRun]);
  useEffect(() => {
    const p = runtime.process;
    if (processRun > 0) {
      p.uTiles.value = p.uFill.value = p.uGrind.value = 0;
      clock.current.process = performance.now() + useShow.getState().process.delay;
    } else {
      p.uTiles.value = p.uFill.value = p.uGrind.value = 1;
      runtime.grind.opacity = 0;
      clock.current.process = null;
    }
  }, [processRun]);

  useFrame(({ size }, delta) => {
    const c = clock.current;
    const show = useShow.getState();
    const now = performance.now();
    const dt = Math.min(delta, 0.05);

    // ---- framing: narrow screens pull the camera back and shift the picture
    if (size.width !== c.size.w || size.height !== c.size.h) {
      const first = c.size.w === 0;
      c.size = { w: size.width, h: size.height };
      const o = viewOffset(size.width, size.height);
      camera.setViewOffset(size.width, size.height, o.x, o.y, size.width, size.height);
      camera.updateProjectionMatrix();
      if (!first && show.phase === 'ready' && !show.userMoved) startTween(c.tween, show.viewIndex, 0.6, show.cameraMove.zoom);
    }

    // ---- requests from the store
    if (c.pending.snap) {
      c.pending.snap = false;
      Object.assign(runtime.state, show.targets);
      runtime.grid.opacity = 1;
    }
    if (c.pending.intro) {
      c.pending.intro = false;
      c.intro = now;
      c.introFrames = 0;
      c.introHandedOff = false;
      const f = frameScale(size.width / size.height);
      camera.position.set(-1.6, 1.5, 4.8).multiplyScalar(f > 1 ? f * 1.2 : 1);
      controls?.target.set(0.4, 0, 0);
      c.tween.t = 1;
    }
    if (c.pending.camera) {
      c.pending.camera = false;
      startTween(c.tween, show.cameraMove.viewIndex, prefersReducedMotion ? 0 : show.cameraMove.duration, show.cameraMove.zoom);
    }

    // ---- intro: outlines, then a scan sheet reveals the solids, then hand over to the first view
    if (c.intro !== null) {
      // hold the clock at zero until shaders are compiled, so a slow first frame does not skip the intro
      if (c.introFrames++ < 2) c.intro = now;
      const f = introAt((now - c.intro) / 1000);
      const sw = SWEEP[show.builtAct];
      const range = sw.end + 2.4 - sw.start;
      runtime.reveal.value = sw.start + range * f.scanFront;
      runtime.edgeReveal.value = sw.start + range * f.edgeFront;
      runtime.sheet.scale = sw.sheet;
      runtime.sheet.x = runtime.reveal.value;
      runtime.sheet.opacity = f.sheet;
      runtime.grid.opacity = f.grid;
      if (f.handoff && !c.introHandedOff) { c.introHandedOff = true; show.finishIntro(); }
      // the visitor jumped to a view before the intro finished
      const skipped = show.phase === 'ready' && !c.introHandedOff;
      if (f.done || skipped) {
        c.intro = null;
        runtime.reveal.value = runtime.edgeReveal.value = 99;
        runtime.sheet.opacity = 0;
        runtime.grid.opacity = 1;
      }
    }

    // ---- build sequence on the male
    if (c.process !== null && now > c.process) {
      const f = processAt((now - c.process) / 1000);
      const p = runtime.process;
      p.uTiles.value = f.tiles; p.uFill.value = f.fill; p.uGrind.value = f.grind;
      runtime.grind.y = -1.05 + 2.1 * f.grind;
      runtime.grind.opacity = f.grinding ? 0.9 : 0;
      show.setProcessStep(f.done ? -1 : f.step);
      if (f.done) { c.process = null; runtime.grind.opacity = 0; }
    }

    // ---- layout or act change: sweep the old geometry away, swap, sweep the new one in
    const act = VIEWS[show.viewIndex].act;
    if (c.morph === null && (show.layout !== show.builtLayout || act !== show.builtAct) && c.intro === null) c.morph = now;
    if (c.morph !== null) {
      const f = morphAt((now - c.morph) / 1000);
      if (f.swap && (show.builtLayout !== show.layout || show.builtAct !== act)) show.layoutBuilt(show.layout, act);
      // the hide sweep runs over the old scene, the reveal over the new one
      const sw = SWEEP[useShow.getState().builtAct];
      const range = sw.end + 1.0 - sw.start;
      runtime.sheet.scale = sw.sheet;
      runtime.reveal.value = runtime.edgeReveal.value = sw.start + range * f.front;
      runtime.sheet.x = runtime.reveal.value;
      runtime.sheet.opacity = f.sheet;
      if (f.done) { c.morph = null; runtime.reveal.value = runtime.edgeReveal.value = 99; runtime.sheet.opacity = 0; }
    }
    runtime.morphing = c.morph !== null;

    // ---- ease every value toward its target
    const rate = prefersReducedMotion ? 60 : 2.6;
    for (const k of KEYS) runtime.state[k] = damp(runtime.state[k], show.targets[k], dt, k === 'spin' ? rate * 0.6 : rate);
    runtime.drift = prefersReducedMotion ? 0 : 0.035 * Math.sin((now / 1000) * 0.21);
    // drilling: the bit turns with the motor; the whole tool rolls only while rotating. Back to sliding, it settles
    // with the bend pointing up again (the driller orients the toolface before sliding).
    runtime.turn += runtime.state.spin * dt;
    runtime.roll += runtime.state.rotary * 1.6 * dt;
    if (show.targets.rotary < 0.5 && runtime.state.rotary < 0.35) {
      const home = Math.round(runtime.roll / (Math.PI * 2)) * Math.PI * 2;
      runtime.roll = damp(runtime.roll, home, dt, 1.8);
    }
    runtime.rim.value = runtime.state.rim;
    runtime.edgeOpacity.value = c.intro !== null ? 0.5 : runtime.state.edges;

    // ---- quarter section: the planes start far outside the part and close in on the axis
    const offset = (1 - smoothstep(Math.max(runtime.state.cut, 0.0001))) * 2.2;
    const walls = runtime.state.cut > 0.002;
    for (const m of runtime.tileWalls) m.visible = walls;
    c.rootMatrix.makeRotationY(runtime.drift);
    CUT_BASE.forEach((base, i) => {
      const plane = runtime.cutPlanes[i];
      plane.copy(base);
      plane.constant = offset;
      plane.applyMatrix4(c.rootMatrix);
      (i === 0 ? runtime.cut0 : runtime.cut1).value.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    });

    // ---- camera move between views (orbit controls take over when the visitor drags)
    const tw = c.tween;
    if (tw.t < 1 && controls) {
      tw.t = Math.min(1, tw.t + dt / Math.max(tw.duration, 0.001));
      const e = easeInOutCubic(tw.t);
      camera.position.lerpVectors(tw.p0, tw.p1, e);
      controls.target.lerpVectors(tw.q0, tw.q1, e);
    }
    runtime.cameraProgress = tw.t;

    function startTween(tween: Tween, viewIndex: number, duration: number, zoom = 1) {
      const aspect = size.width / size.height;
      const v = VIEWS[viewIndex], shot = aspect < 1 && v.portrait ? v.portrait : v;
      const f = frameScale(aspect) * zoom;
      tween.q0.copy(controls?.target ?? tween.q1);
      tween.p0.copy(camera.position);
      tween.q1.fromArray(shot.target);
      tween.p1.fromArray(shot.camera).sub(tween.q1).multiplyScalar(f).add(tween.q1);
      tween.t = 0;
      tween.duration = duration;
    }
  }, -2);

  return null;
}
