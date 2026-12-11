import { ACTS, VIEWS, viewsOf } from '../content/views';
import { useShow } from '../state/store';

/** Brand, plus toggles for the current view. A toggle stops the tour, since the visitor is now exploring. */
export function Header() {
  const t = useShow((s) => s.targets);
  const act = useShow((s) => VIEWS[s.viewIndex].act);
  const { toggleSeparate, toggleSection, toggleSpin, replayIntro, stopTour, setView } = useShow.getState();
  const openAct = (id: typeof act) => { if (id === act) return; stopTour(); setView(viewsOf(id)[0].index); };
  return (
    <header className="top">
      <div className="brand">INFILTRATED CARBIDE</div>
      <div className="acts" role="tablist">
        {ACTS.map((a) => (
          <button key={a.id} role="tab" aria-selected={a.id === act} onClick={() => openAct(a.id)}>{a.name}</button>
        ))}
      </div>
      <div className="tools">
        <button aria-pressed={Math.abs(t.pull) > 0.5} onClick={toggleSeparate}>Separate</button>
        <button aria-pressed={t.cut > 0.5} onClick={toggleSection}>Section</button>
        <button aria-pressed={t.spin > 1} onClick={toggleSpin}>Spin</button>
        <button aria-label="Replay intro" onClick={replayIntro}>Replay</button>
      </div>
    </header>
  );
}
