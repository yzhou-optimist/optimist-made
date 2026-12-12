import { Plane, Vector3, Vector4, type Mesh, type Object3D } from 'three';
import type { NodeName, Targets } from '../content/views';
import { INTRO_TARGETS } from '../state/store';

/**
 * Values that change every frame. They live in one plain mutable object instead of React state:
 * the Director writes them in useFrame, the scene components read them in their own useFrame,
 * and React never re-renders because of them. (React Three Fiber calls this "transient updates".)
 */
export interface Uniform<T> { value: T }

export const runtime = {
  /** current values, eased toward the store's targets */
  state: { ...INTRO_TARGETS } as Targets,
  /** slow sway of the whole model, radians */
  drift: 0,
  /** drilling act: how far the bit has turned, and how far the whole tool has rolled, radians */
  turn: 0,
  roll: 0,

  /** world x beyond which solids are hidden (scan-sheet reveal); 99 = everything visible */
  reveal: { value: 99 } as Uniform<number>,
  /** same for outlines, which draw in ahead of the solids */
  edgeReveal: { value: 99 } as Uniform<number>,
  edgeOpacity: { value: 0 } as Uniform<number>,
  /** carbide highlight, shared by every carbide material */
  rim: { value: 0 } as Uniform<number>,
  /** section planes as (normal, constant) in world space, for the tile shader */
  cut0: { value: new Vector4() } as Uniform<Vector4>,
  cut1: { value: new Vector4() } as Uniform<Vector4>,
  /** the same planes as three.js objects, used for clipping */
  cutPlanes: [new Plane(), new Plane()] as [Plane, Plane],

  /** build sequence on the male, 1 = finished. Female materials always see "finished". */
  process: {
    uTiles: { value: 1 } as Uniform<number>,
    uFill: { value: 1 } as Uniform<number>,
    uGrind: { value: 1 } as Uniform<number>,
    uGroove: { value: 0 } as Uniform<number>,
  },

  sheet: { x: 0, opacity: 0, scale: 1 },
  grid: { opacity: 0 },
  grind: { y: 0, opacity: 0 },
  /** camera move is this far along, 0..1 (labels wait until it is nearly done) */
  cameraProgress: 1,
  /** a layout morph is playing (labels hide) */
  morphing: false,

  /** side walls of every tile mesh: hidden unless the section is open (only a cut shows them) */
  tileWalls: new Set<Mesh>(),

  /** scene nodes labels can be pinned to; each scene registers its own */
  nodes: {} as Partial<Record<NodeName, Object3D>>,
  /** label DOM nodes, registered by src/ui/Labels.tsx, positioned by src/scene/LabelProjector.tsx */
  labels: [] as { el: HTMLElement; on: NodeName; at: Vector3; born: number }[],
};

export type ProcessUniforms = typeof runtime.process;
export const FINISHED: ProcessUniforms = {
  uTiles: { value: 1 }, uFill: { value: 1 }, uGrind: { value: 1 }, uGroove: { value: 0 },
};
