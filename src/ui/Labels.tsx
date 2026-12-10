import { useLayoutEffect, useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import { useCurrentView, useShow } from '../state/store';
import { runtime } from '../scene/runtime';

/**
 * Callout labels for the current view. React renders the DOM; src/scene/LabelProjector.tsx moves it every frame.
 * The two meet in runtime.labels.
 */
export function Labels() {
  const view = useCurrentView();
  const phase = useShow((s) => s.phase);
  const labels = useMemo(() => (phase === 'ready' ? view.labels : []), [phase, view]);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useLayoutEffect(() => {
    const born = performance.now();
    runtime.labels = labels.flatMap((l, i) => {
      const el = refs.current[i];
      if (!el) return [];
      const a = (l.at[2] * Math.PI) / 180;
      const at = new Vector3(l.at[0] * Math.cos(a), l.at[1], l.at[0] * Math.sin(a));
      return [{ el, side: l.part.startsWith('m_') ? 'male' as const : 'female' as const, at, born }];
    });
    return () => { runtime.labels = []; };
  }, [labels]);

  return (
    <div className="labels" aria-hidden="true">
      {labels.map((l, i) => (
        <div key={`${view.id}-${l.text}`} ref={(el) => { refs.current[i] = el; }}
          className={`label${l.below ? ' below' : ''}${l.wideOnly ? ' wide-only' : ''}`} style={{ opacity: 0 }}>
          <i />
          <span>{l.text}</span>
        </div>
      ))}
    </div>
  );
}
