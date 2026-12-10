import { useShow } from '../state/store';

/** Brand, plus toggles for the current view. A toggle stops the tour, since the visitor is now exploring. */
export function Header() {
  const t = useShow((s) => s.targets);
  const { toggleSeparate, toggleSection, toggleSpin, replayIntro } = useShow.getState();
  return (
    <header className="top">
      <div className="brand">INFILTRATED CARBIDE</div>
      <div className="tools">
        <button aria-pressed={Math.abs(t.pull) > 0.5} onClick={toggleSeparate}>Separate</button>
        <button aria-pressed={t.cut > 0.5} onClick={toggleSection}>Section</button>
        <button aria-pressed={t.spin > 1} onClick={toggleSpin}>Spin</button>
        <button aria-label="Replay intro" onClick={replayIntro}>Replay</button>
      </div>
    </header>
  );
}
