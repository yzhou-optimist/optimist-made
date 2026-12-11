import { useEffect } from 'react';
import { STEER_HOLD, TOUR_HOLD, VARIANTS, VARIANT_HOLD, VIEWS } from '../content/views';
import { useShow } from '../state/store';

/** While the tour plays: move to the next view after each view's hold time, and step through layouts on the layouts view. */
export function useTour() {
  const touring = useShow((s) => s.touring);
  const phase = useShow((s) => s.phase);
  const viewIndex = useShow((s) => s.viewIndex);
  const viewRun = useShow((s) => s.viewRun);
  const variantIndex = useShow((s) => s.variantIndex);

  useEffect(() => {
    if (!touring || phase !== 'ready') return;
    const hold = VIEWS[viewIndex].hold ?? TOUR_HOLD;
    const timer = setTimeout(() => useShow.getState().setView(viewIndex + 1), hold);
    return () => clearTimeout(timer);
  }, [touring, phase, viewIndex, viewRun]);

  // on the steer view: slide first, then rotate
  useEffect(() => {
    if (!touring || phase !== 'ready' || !VIEWS[viewIndex].steer) return;
    const timer = setTimeout(() => useShow.getState().setRotary(1), STEER_HOLD);
    return () => clearTimeout(timer);
  }, [touring, phase, viewIndex, viewRun]);

  useEffect(() => {
    if (!touring || phase !== 'ready' || !VIEWS[viewIndex].layouts || variantIndex >= VARIANTS.length - 1) return;
    const timer = setTimeout(() => useShow.getState().setVariant(variantIndex + 1), VARIANT_HOLD);
    return () => clearTimeout(timer);
  }, [touring, phase, viewIndex, viewRun, variantIndex]);
}
