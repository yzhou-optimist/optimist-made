import type { LayoutId } from '../geometry/profiles';

/** Values that ease toward a target every frame. See src/scene/runtime.ts. */
export interface Targets {
  /** how far the female slides off along the axis (scene units; negative slides it the other way) */
  pull: number;
  /** 0..1, quarter section cut away */
  cut: number;
  /** male rotation speed, rad/s */
  spin: number;
  /** 0..1, ice-blue highlight on the carbide */
  rim: number;
  /** 0..1, fluid particles in the running gap */
  flow: number;
  /** 0..1, outline opacity */
  edges: number;
  /** 0 = sliding (only the motor turns the bit), 1 = rotating (the whole tool turns too) */
  rotary: number;
  /** 0..1, how much of the well path is drawn */
  path: number;
}

/** The two parts of the story, each with its own scene. */
export type ActId = 'bearing' | 'drilling';
export const ACTS: { id: ActId; name: string }[] = [
  { id: 'bearing', name: 'Bearing' },
  { id: 'drilling', name: 'Drilling' },
];

/**
 * Scene nodes a label can be pinned to. Bearing act: male, female. Drilling act: lower (bit to bend, does not
 * spin), upper (above the bend).
 */
export type NodeName = 'male' | 'female' | 'lower' | 'upper';

export interface Label {
  on: NodeName;
  /** [radius, axial position, angle in degrees] in that node's frame */
  at: [r: number, y: number, deg: number];
  text: string;
  /** hang the label below the point instead of above */
  below?: boolean;
  /** hide on narrow screens */
  wideOnly?: boolean;
}

/** One chapter of the tour. */
export interface View extends Targets {
  id: string;
  act: ActId;
  title: string;
  /** camera position and look-at (bearing axis = world X, origin = bearing centre) */
  camera: [number, number, number];
  target: [number, number, number];
  labels: Label[];
  /** show these as step chips and play the build sequence on entry */
  steps?: string[];
  /** show the layout chips */
  layouts?: boolean;
  /** show the slide / rotate chips */
  steer?: boolean;
  /** different camera and look-at for portrait screens, where a long scene does not fit side-on */
  portrait?: { camera: [number, number, number]; target: [number, number, number] };
  /** how long the tour stays on this view, ms */
  hold?: number;
}

export interface Variant {
  id: LayoutId;
  name: string;
  pull: number;
  cut: number;
  /** where the Separate button moves the female */
  separate: number;
  /** camera distance relative to the view's camera, for layouts bigger than the rest */
  zoom?: number;
}

type Defaults = 'act' | 'rotary' | 'path';
const bearing = (v: Omit<View, Defaults>): View => ({ act: 'bearing', rotary: 0, path: 0, ...v });
const drilling = (v: Omit<View, Defaults> & Partial<Pick<View, 'rotary' | 'path'>>): View => ({ act: 'drilling', rotary: 0, path: 0, ...v });

export const VIEWS: View[] = [
  bearing({
    id: 'overview',
    title: 'Wear surface',
    camera: [-1.55, 1.05, 3.0], target: [0.15, -0.08, 0],
    pull: 0.95, cut: 0, spin: 0.25, rim: 0.15, flow: 0, edges: 0.14,
    labels: [],
  }),
  bearing({
    id: 'surface',
    title: 'Tiled face',
    camera: [-0.85, 0.95, 1.55], target: [-0.1, 0.22, 0.18],
    pull: 1.7, cut: 0, spin: 0.12, rim: 0.55, flow: 0, edges: 0.1,
    labels: [
      { on: 'male', at: [0.47, -0.2, 128], text: 'Carbide tile' },
      { on: 'male', at: [0.47, 0.12, 105], text: 'Matrix', below: true },
    ],
  }),
  bearing({
    id: 'infiltrated',
    title: 'Build',
    steps: ['Tiles', 'Infiltration', 'Grinding'],
    camera: [-0.95, 1.0, 2.35], target: [0.05, 0, 0],
    pull: 3.2, cut: 0, spin: 0, rim: 0.2, flow: 0, edges: 0.12, hold: 9500,
    labels: [],
  }),
  bearing({
    id: 'section',
    title: 'Section',
    camera: [-0.42, 0.66, 1.02], target: [-0.08, 0.47, 0],
    pull: 0, cut: 1, spin: 0, rim: 0.3, flow: 0, edges: 0.1,
    labels: [
      { on: 'female', at: [0.57, -0.12, 180], text: 'Steel' },
      { on: 'female', at: [0.485, 0.02, 180], text: 'Carbide', wideOnly: true },
      { on: 'male', at: [0.458, -0.02, 180], text: 'Carbide', below: true, wideOnly: true },
      { on: 'male', at: [0.39, -0.16, 180], text: 'Steel', below: true },
    ],
  }),
  bearing({
    id: 'running',
    title: 'Running',
    camera: [-1.55, 1.15, 1.75], target: [0.1, 0.16, 0.16],
    pull: 0, cut: 1, spin: 3.0, rim: 0.25, flow: 1, edges: 0.1,
    labels: [],
  }),
  bearing({
    id: 'layouts',
    title: 'Layouts',
    camera: [-1.8, 1.15, 2.75], target: [0.2, -0.02, 0],
    pull: 0, cut: 1, spin: 0.4, rim: 0.3, flow: 0, edges: 0.12, layouts: true, hold: 26000,
    labels: [],
  }),
  // ---- drilling act: a directional drilling motor, bit to power section. Lower frame = bit to bend.
  drilling({
    id: 'downhole',
    title: 'Downhole',
    camera: [-1.0, 5.5, 21], target: [3.0, 3.0, 0],
    portrait: { camera: [-9.2, 4.9, 4.9], target: [2.0, 2.8, 0] },
    pull: 0, cut: 0, spin: 1.4, rim: 0.2, flow: 0.7, edges: 0.08, path: 1,
    labels: [],
  }),
  drilling({
    id: 'bit',
    title: 'Bit',
    camera: [-7.5, 1.15, 2.3], target: [-4.75, 0.05, 0],
    pull: 0, cut: 0, spin: 1.1, rim: 0.45, flow: 1, edges: 0.06,
    labels: [{ on: 'lower', at: [0.6, -4.95, 70], text: 'Cutters', below: true }],
  }),
  drilling({
    id: 'bearings',
    title: 'Bearings',
    camera: [-3.2, 2.0, 4.2], target: [-2.6, 0.1, 0],
    pull: 0, cut: 1, spin: 0.9, rim: 0.35, flow: 0.5, edges: 0.08,
    labels: [
      { on: 'lower', at: [0.3, -3.65, 135], text: 'Radial bearing', below: true },
      { on: 'lower', at: [0.4, -2.85, 135], text: 'Thrust stack' },
      { on: 'lower', at: [0.3, -1.55, 135], text: 'Radial bearing', below: true, wideOnly: true },
    ],
  }),
  drilling({
    id: 'bend',
    title: 'Bend',
    camera: [-0.6, 1.5, 3.1], target: [-0.1, 0.12, 0],
    pull: 0, cut: 1, spin: 1.3, rim: 0.35, flow: 0.4, edges: 0.08,
    labels: [
      { on: 'lower', at: [0.15, -0.75, 135], text: 'Joint', below: true },
      { on: 'lower', at: [0.6, 0, 110], text: 'Bend' },
    ],
  }),
  drilling({
    id: 'power',
    title: 'Power',
    camera: [1.7, 1.7, 2.4], target: [2.7, 0.25, 0.1],
    pull: 0, cut: 1, spin: 1.0, rim: 0.25, flow: 1, edges: 0.08,
    labels: [
      { on: 'upper', at: [0.19, 2.9, 135], text: 'Rotor', below: true },
      { on: 'upper', at: [0.36, 3.7, 135], text: 'Stator' },
    ],
  }),
  drilling({
    id: 'steer',
    title: 'Steer',
    camera: [-4.6, 4.2, 9.5], target: [-6.2, 0.6, 0],
    pull: 0, cut: 0, spin: 1.2, rim: 0.3, flow: 0.4, edges: 0.06, path: 1, rotary: 0, steer: true, hold: 12000,
    labels: [],
  }),
];

export const VARIANTS: Variant[] = [
  { id: 'journal', name: 'Journal', pull: 0, cut: 1, separate: 1.7 },
  { id: 'thrust', name: 'Radial + thrust', pull: -0.55, cut: 0, separate: -1.2 },
  { id: 'grooved', name: 'Grooved', pull: 0.9, cut: 0, separate: 1.7 },
  { id: 'stack', name: 'Stacked', pull: 0, cut: 1, separate: 1.7 },
  { id: 'nested', name: 'Nested', pull: -0.42, cut: 1, separate: -1.9, zoom: 1.6 },
  { id: 'spherical', name: 'Spherical', pull: -0.5, cut: 1, separate: -1.4, zoom: 1.15 },
  { id: 'gyro', name: 'Gyro', pull: 0, cut: 1, separate: -1.7, zoom: 1.45 },
];

/** Default time on a view during the tour, and between layouts on the layouts view. ms */
export const TOUR_HOLD = 7500;
export const VARIANT_HOLD = 3600;
/** on the steer view, how long the tour slides before it switches to rotating. ms */
export const STEER_HOLD = 5500;

/** Views of one act, with their index in VIEWS. */
export const viewsOf = (act: ActId) => VIEWS.flatMap((v, index) => (v.act === act ? [{ view: v, index }] : []));
/** delay before the build sequence starts on the infiltrated view, ms */
export const PROCESS_DELAY = 900;
