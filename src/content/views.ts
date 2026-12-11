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
}

/** Which part a label is attached to: m_ = male, f_ = female. */
export type PartName = 'm_body' | 'm_matrix' | 'm_tiles' | 'f_body' | 'f_matrix' | 'f_tiles';

export interface Label {
  part: PartName;
  /** [radius, axial position, angle in degrees] in the bearing frame */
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
  title: string;
  /** camera position and look-at (bearing axis = world X, origin = bearing centre) */
  camera: [number, number, number];
  target: [number, number, number];
  labels: Label[];
  /** show these as step chips and play the build sequence on entry */
  steps?: string[];
  /** show the layout chips */
  layouts?: boolean;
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

export const VIEWS: View[] = [
  {
    id: 'overview',
    title: 'Wear surface',
    camera: [-1.55, 1.05, 3.0], target: [0.15, -0.08, 0],
    pull: 0.95, cut: 0, spin: 0.25, rim: 0.15, flow: 0, edges: 0.14,
    labels: [],
  },
  {
    id: 'surface',
    title: 'Tiled face',
    camera: [-0.85, 0.95, 1.55], target: [-0.1, 0.22, 0.18],
    pull: 1.7, cut: 0, spin: 0.12, rim: 0.55, flow: 0, edges: 0.1,
    labels: [
      { part: 'm_tiles', at: [0.47, -0.2, 128], text: 'Carbide tile' },
      { part: 'm_matrix', at: [0.47, 0.12, 105], text: 'Matrix', below: true },
    ],
  },
  {
    id: 'infiltrated',
    title: 'Build',
    steps: ['Tiles', 'Infiltration', 'Grinding'],
    camera: [-0.95, 1.0, 2.35], target: [0.05, 0, 0],
    pull: 3.2, cut: 0, spin: 0, rim: 0.2, flow: 0, edges: 0.12, hold: 9500,
    labels: [],
  },
  {
    id: 'section',
    title: 'Section',
    camera: [-0.42, 0.66, 1.02], target: [-0.08, 0.47, 0],
    pull: 0, cut: 1, spin: 0, rim: 0.3, flow: 0, edges: 0.1,
    labels: [
      { part: 'f_body', at: [0.57, -0.12, 180], text: 'Steel' },
      { part: 'f_tiles', at: [0.485, 0.02, 180], text: 'Carbide', wideOnly: true },
      { part: 'm_tiles', at: [0.458, -0.02, 180], text: 'Carbide', below: true, wideOnly: true },
      { part: 'm_body', at: [0.39, -0.16, 180], text: 'Steel', below: true },
    ],
  },
  {
    id: 'running',
    title: 'Running',
    camera: [-1.55, 1.15, 1.75], target: [0.1, 0.16, 0.16],
    pull: 0, cut: 1, spin: 3.0, rim: 0.25, flow: 1, edges: 0.1,
    labels: [],
  },
  {
    id: 'layouts',
    title: 'Layouts',
    camera: [-1.8, 1.15, 2.75], target: [0.2, -0.02, 0],
    pull: 0, cut: 1, spin: 0.4, rim: 0.3, flow: 0, edges: 0.12, layouts: true, hold: 26000,
    labels: [],
  },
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
/** delay before the build sequence starts on the infiltrated view, ms */
export const PROCESS_DELAY = 900;
