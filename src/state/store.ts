import { create } from 'zustand';
import { PROCESS_DELAY, VARIANTS, VIEWS, type ActId, type Targets } from '../content/views';
import type { LayoutId } from '../geometry/profiles';
import { prefersReducedMotion } from '../lib/motion';

/**
 * Everything the UI shows or the user can change. It changes a few times a minute, not 60 times a second:
 * values that move every frame live in src/scene/runtime.ts instead, so React never re-renders per frame.
 *
 * "Runs" are counters. Bumping one tells the scene to start that animation again; see src/scene/Director.tsx.
 */
export interface ShowState {
  /** 'intro' while the opening scan plays */
  phase: 'intro' | 'ready';
  viewIndex: number;
  /** increments on every setView, so timers restart even when the index does not change */
  viewRun: number;
  variantIndex: number;
  /** layout the user asked for */
  layout: LayoutId;
  /** layout whose geometry is on screen; it trails `layout` while the morph sweep plays */
  builtLayout: LayoutId;
  /** act whose scene is on screen; it trails the current view's act during the sweep between acts */
  builtAct: ActId;
  targets: Targets;
  touring: boolean;
  /** camera move requested by the last setView */
  cameraMove: { viewIndex: number; duration: number; zoom: number; run: number };
  /** the user dragged the camera since the last view change */
  userMoved: boolean;
  introRun: number;
  /** 0 means no build sequence is running */
  process: { run: number; delay: number };
  /** which step chip is lit, -1 for none */
  processStep: number;
  /** jump straight to the targets with no easing (first load on a deep link, reduced motion) */
  snapRun: number;

  setView: (index: number, options?: { duration?: number }) => void;
  next: () => void;
  prev: () => void;
  setVariant: (index: number) => void;
  toggleSeparate: () => void;
  toggleSection: () => void;
  toggleSpin: () => void;
  startTour: () => void;
  stopTour: () => void;
  replayIntro: () => void;
  finishIntro: () => void;
  startProcess: (delay?: number) => void;
  endProcess: () => void;
  setProcessStep: (step: number) => void;
  layoutBuilt: (layout: LayoutId, act: ActId) => void;
  setRotary: (rotary: number) => void;
  markUserMoved: () => void;
  /** start on a view without the intro, values snapped */
  startAt: (index: number) => void;
}

const wrap = (i: number, n: number) => ((i % n) + n) % n;
const targetsOf = ({ pull, cut, spin, rim, flow, edges, rotary, path }: Targets): Targets => ({ pull, cut, spin, rim, flow, edges, rotary, path });
/** particles only make sense when the gap is cut open and the male is turning fast */
const flowFor = (t: Targets) => (t.cut > 0.5 && t.spin > 1 ? 1 : 0);

export const INTRO_TARGETS: Targets = { pull: 2.2, cut: 0, spin: 0, rim: 0, flow: 0, edges: 0, rotary: 0, path: 0 };

export const useShow = create<ShowState>()((set, get) => ({
  phase: 'intro',
  viewIndex: 0,
  viewRun: 0,
  variantIndex: 0,
  layout: 'journal',
  builtLayout: 'journal',
  builtAct: 'bearing',
  targets: INTRO_TARGETS,
  touring: !prefersReducedMotion,
  cameraMove: { viewIndex: 0, duration: 0, zoom: 1, run: 0 },
  userMoved: false,
  introRun: 0,
  process: { run: 0, delay: 0 },
  processStep: -1,
  snapRun: 0,

  setView(index, { duration = 2 } = {}) {
    const s = get();
    const prev = VIEWS[s.viewIndex];
    const viewIndex = wrap(index, VIEWS.length);
    const view = VIEWS[viewIndex];
    set({
      phase: 'ready',
      viewIndex,
      viewRun: s.viewRun + 1,
      targets: targetsOf(view),
      cameraMove: { viewIndex, duration, zoom: 1, run: s.cameraMove.run + 1 },
      userMoved: false,
      // with reduced motion there is no sweep between acts either
      ...(prefersReducedMotion ? { builtAct: view.act } : {}),
    });
    if (prev.steps && !view.steps) get().endProcess();
    if (!view.layouts && s.layout !== 'journal') get().setVariant(0);
    if (view.layouts) get().setVariant(get().variantIndex);
    if (view.steps) get().startProcess(prefersReducedMotion ? 0 : PROCESS_DELAY);
  },
  next: () => { get().stopTour(); get().setView(get().viewIndex + 1); },
  prev: () => { get().stopTour(); get().setView(get().viewIndex - 1); },

  setVariant(index) {
    const s = get();
    const variantIndex = wrap(index, VARIANTS.length);
    const v = VARIANTS[variantIndex];
    const onLayoutsView = VIEWS[s.viewIndex].layouts;
    // big layouts pull the camera back; going back to a normal one brings it in again
    const zoom = onLayoutsView ? (v.zoom ?? 1) : 1;
    if (onLayoutsView && zoom !== s.cameraMove.zoom) {
      set({ cameraMove: { viewIndex: s.viewIndex, duration: 1.6, zoom, run: s.cameraMove.run + 1 } });
    }
    set({
      variantIndex,
      layout: v.id,
      targets: onLayoutsView ? { ...s.targets, pull: v.pull, cut: v.cut, flow: 0 } : s.targets,
      // with reduced motion there is no morph sweep, so the new geometry goes straight in
      builtLayout: prefersReducedMotion ? v.id : s.builtLayout,
    });
  },

  toggleSeparate() {
    const { targets, builtLayout, viewIndex } = get();
    get().stopTour();
    // drilling: an exploded view along the tool; bearing: the female slides off the way its layout allows
    const apart = VIEWS[viewIndex].act === 'drilling' ? 1.2 : (VARIANTS.find((v) => v.id === builtLayout)?.separate ?? 1.7);
    const pull = Math.abs(targets.pull) > 0.5 ? 0 : apart;
    set({ targets: { ...targets, pull } });
  },
  toggleSection() {
    const { targets, viewIndex } = get();
    get().stopTour();
    const t = { ...targets, cut: targets.cut > 0.5 ? 0 : 1 };
    set({ targets: { ...t, flow: VIEWS[viewIndex].act === 'drilling' ? t.flow : flowFor(t) } });
  },
  toggleSpin() {
    const { targets, viewIndex } = get();
    get().stopTour();
    const t = { ...targets, spin: targets.spin > 1 ? 0.25 : 3.0 };
    set({ targets: { ...t, flow: VIEWS[viewIndex].act === 'drilling' ? t.flow : flowFor(t) } });
  },

  startTour: () => set({ touring: true }),
  stopTour: () => set({ touring: false }),

  replayIntro() {
    get().endProcess();
    set((s) => ({
      phase: 'intro',
      touring: true,
      viewIndex: 0,
      introRun: s.introRun + 1,
      variantIndex: 0,
      layout: 'journal',
      builtLayout: 'journal',
      builtAct: 'bearing',
      targets: INTRO_TARGETS,
      snapRun: s.snapRun + 1,
    }));
  },
  finishIntro: () => get().setView(0, { duration: 2.4 }),

  startProcess: (delay = 0) => set((s) => ({ process: { run: s.process.run + 1, delay }, processStep: -1 })),
  endProcess: () => set({ process: { run: 0, delay: 0 }, processStep: -1 }),
  setProcessStep: (processStep) => { if (get().processStep !== processStep) set({ processStep }); },

  layoutBuilt: (builtLayout, builtAct) => set({ builtLayout, builtAct }),
  setRotary: (rotary) => set((s) => ({ targets: { ...s.targets, rotary } })),
  markUserMoved: () => { if (!get().userMoved || get().touring) set({ userMoved: true, touring: false }); },

  startAt(index) {
    get().setView(index, { duration: 0 });
    set((s) => ({ snapRun: s.snapRun + 1, touring: s.touring && index === 0, builtAct: VIEWS[s.viewIndex].act, builtLayout: s.layout }));
  },
}));

/** The view the store is on. */
export const useCurrentView = () => useShow((s) => VIEWS[s.viewIndex]);
