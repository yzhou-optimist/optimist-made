import { useEffect } from 'react';
import { VIEWS } from '../content/views';
import { prefersReducedMotion } from '../lib/motion';
import { useShow } from '../state/store';

const viewFromHash = () => VIEWS.findIndex((v) => v.id === location.hash.slice(1));

/**
 * Start-up, deep links and the keyboard.
 * - #section in the URL opens that view directly; otherwise the intro plays.
 * - The URL follows the current view, so any view can be shared.
 * - Arrow keys step through views.
 */
export function useUrlAndKeys() {
  useEffect(() => {
    const start = viewFromHash();
    if (prefersReducedMotion || start > 0) useShow.getState().startAt(Math.max(start, 0));
    else useShow.getState().replayIntro();
  }, []);

  useEffect(() => useShow.subscribe((s, prev) => {
    if (s.phase !== 'ready' || (s.viewIndex === prev.viewIndex && prev.phase === 'ready')) return;
    const id = VIEWS[s.viewIndex].id;
    if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  }), []);

  useEffect(() => {
    const onHash = () => {
      const i = viewFromHash();
      const s = useShow.getState();
      if (i >= 0 && i !== s.viewIndex) { s.stopTour(); s.setView(i); }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') useShow.getState().next();
      if (e.key === 'ArrowLeft') useShow.getState().prev();
    };
    addEventListener('hashchange', onHash);
    addEventListener('keydown', onKey);
    return () => { removeEventListener('hashchange', onHash); removeEventListener('keydown', onKey); };
  }, []);
}
