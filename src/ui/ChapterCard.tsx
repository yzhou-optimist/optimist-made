import { useEffect, useState } from 'react';
import { VARIANTS, VIEWS, viewsOf } from '../content/views';
import { prefersReducedMotion } from '../lib/motion';
import { useShow } from '../state/store';

/** How long the old text takes to fade out before the new text replaces it, ms (matches the CSS transition). */
const FADE = 380;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Index and title for the current view. On a view change the old card fades out, then the new one fades in;
 * `shown` lags behind the store's viewIndex by one fade.
 */
export function ChapterCard() {
  const phase = useShow((s) => s.phase);
  const viewIndex = useShow((s) => s.viewIndex);
  const viewRun = useShow((s) => s.viewRun);
  // the card on screen, and the view change it belongs to
  const [shown, setShown] = useState({ index: viewIndex, run: -1 });
  const out = phase === 'intro' || shown.run !== viewRun;

  useEffect(() => {
    if (phase === 'intro') return;
    const timer = setTimeout(() => setShown({ index: viewIndex, run: viewRun }), prefersReducedMotion ? 0 : FADE);
    return () => clearTimeout(timer);
  }, [phase, viewIndex, viewRun]);

  const view = VIEWS[shown.index];
  // numbered within its act
  const act = viewsOf(view.act);
  const position = act.findIndex((v) => v.index === shown.index);
  return (
    <section className={`card${out ? ' out' : ''}`} aria-live="polite">
      <span className="index">{pad(position + 1)} / {pad(act.length)}</span>
      <h1>{view.title}</h1>
      {view.steps && <ProcessSteps steps={view.steps} />}
      {view.layouts && <LayoutPicker />}
      {view.steer && <SteerPicker />}
    </section>
  );
}

/** Lights up the step the build sequence is on. Clicking replays it. */
function ProcessSteps({ steps }: { steps: string[] }) {
  const step = useShow((s) => s.processStep);
  const startProcess = useShow((s) => s.startProcess);
  return (
    <div className="chips steps">
      {steps.map((label, i) => (
        <button key={label} tabIndex={-1} aria-pressed={i === step} onClick={() => startProcess()}>{label}</button>
      ))}
    </div>
  );
}

/** Sliding (only the motor turns the bit) or rotating (the whole tool turns). */
function SteerPicker() {
  const rotary = useShow((s) => s.targets.rotary);
  const pick = (r: number) => { useShow.getState().stopTour(); useShow.getState().setRotary(r); };
  return (
    <div className="chips">
      <button aria-pressed={rotary < 0.5} onClick={() => pick(0)}>Slide</button>
      <button aria-pressed={rotary >= 0.5} onClick={() => pick(1)}>Rotate</button>
    </div>
  );
}

function LayoutPicker() {
  const variantIndex = useShow((s) => s.variantIndex);
  const pick = (i: number) => { useShow.getState().stopTour(); useShow.getState().setVariant(i); };
  return (
    <div className="chips">
      {VARIANTS.map((v, i) => (
        <button key={v.id} aria-pressed={i === variantIndex} onClick={() => pick(i)}>{v.name}</button>
      ))}
    </div>
  );
}
