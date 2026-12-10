/** Pure timing helpers: given seconds since a sequence started, say where every animated value should be. */

export const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
export const smoothstep = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** Move `current` toward `target`, frame-rate independent. Higher `rate` means faster. */
export const damp = (current: number, target: number, dt: number, rate: number) =>
  current + (target - current) * (1 - Math.exp(-dt * rate));

const span = (t: number, [a, b]: readonly [number, number]) => smoothstep((t - a) / (b - a));

/** Build sequence on the male: tiles drop in, the matrix infiltrates, then a grinding pass. Seconds. */
export const PROCESS = { tiles: [0.1, 2.5], fill: [2.7, 4.7], grind: [5.0, 6.9], end: 7.4 } as const;

export interface ProcessFrame { tiles: number; fill: number; grind: number; grinding: boolean; step: 0 | 1 | 2; done: boolean }

export function processAt(t: number): ProcessFrame {
  return {
    tiles: span(t, PROCESS.tiles),
    fill: span(t, PROCESS.fill),
    grind: span(t, PROCESS.grind),
    grinding: t > PROCESS.grind[0] && t < PROCESS.grind[1],
    step: t < PROCESS.fill[0] - 0.1 ? 0 : t < PROCESS.grind[0] - 0.1 ? 1 : 2,
    done: t > PROCESS.end,
  };
}

/** Intro: outlines draw in, then a scan sheet reveals the solids, then the camera hands over to the first view. */
export const INTRO = { edges: [0, 2.0], scan: [0.9, 3.3], handoff: 3.5, end: 3.6 } as const;

export interface IntroFrame { edgeFront: number; scanFront: number; sheet: number; grid: number; handoff: boolean; done: boolean }

export function introAt(t: number): IntroFrame {
  const scanFront = span(t, INTRO.scan);
  const scanning = t > INTRO.scan[0] && t < INTRO.scan[1];
  return {
    edgeFront: span(t, INTRO.edges),
    scanFront,
    sheet: scanning ? Math.sin(Math.PI * scanFront) : 0,
    grid: smoothstep(t / 2),
    handoff: t > INTRO.handoff,
    done: t > INTRO.end,
  };
}

/** Layout change: sweep the old layout away, swap geometry, sweep the new one in. */
export const MORPH = { out: [0, 0.7], in: [0.75, 1.85], end: 1.9 } as const;

export interface MorphFrame { front: number; sheet: number; swap: boolean; done: boolean }

/** front runs 1 -> 0 while hiding and 0 -> 1 while revealing (fraction of the sweep range). */
export function morphAt(t: number): MorphFrame {
  if (t < MORPH.in[0]) return { front: 1 - span(t, MORPH.out), sheet: 0.6, swap: false, done: false };
  const k = span(t, MORPH.in);
  return { front: k, sheet: Math.sin(Math.PI * k), swap: true, done: t > MORPH.end };
}
