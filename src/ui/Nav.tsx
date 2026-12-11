import { VIEWS, viewsOf } from '../content/views';
import { useShow } from '../state/store';

/** Previous / dots / next, plus play-pause for the guided tour. */
export function Nav() {
  const viewIndex = useShow((s) => s.viewIndex);
  const touring = useShow((s) => s.touring);
  const { next, prev, setView, stopTour, startTour } = useShow.getState();
  const togglePlay = () => {
    if (touring) return stopTour();
    startTour();
    setView(viewIndex + 1);
  };
  return (
    <nav className="views">
      <button aria-label="Previous view" onClick={prev}>←</button>
      <div className="dots">
        {viewsOf(VIEWS[viewIndex].act).map(({ view: v, index: i }) => (
          <button key={v.id} aria-label={v.title} title={v.title} aria-current={i === viewIndex}
            onClick={() => { stopTour(); setView(i); }} />
        ))}
      </div>
      <button aria-label="Next view" onClick={next}>→</button>
      <button aria-label={touring ? 'Pause tour' : 'Play tour'} aria-pressed={touring} onClick={togglePlay}>
        {touring ? '❚❚' : '▶'}
      </button>
    </nav>
  );
}
