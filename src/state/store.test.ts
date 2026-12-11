import { beforeEach, describe, expect, it } from 'vitest';
import { VARIANTS, VIEWS } from '../content/views';
import { useShow } from './store';

const initial = useShow.getState();
const index = (id: string) => VIEWS.findIndex((v) => v.id === id);

describe('show store', () => {
  beforeEach(() => useShow.setState(initial, true));

  it('takes a view’s targets and asks the camera to move', () => {
    useShow.getState().setView(index('section'));
    const s = useShow.getState();
    expect(s.phase).toBe('ready');
    expect(s.targets.cut).toBe(1);
    expect(s.cameraMove.viewIndex).toBe(index('section'));
  });

  it('wraps around at both ends', () => {
    useShow.getState().setView(-1);
    expect(useShow.getState().viewIndex).toBe(VIEWS.length - 1);
    useShow.getState().setView(VIEWS.length);
    expect(useShow.getState().viewIndex).toBe(0);
  });

  it('starts the build sequence on the infiltrated view and stops it when leaving', () => {
    useShow.getState().setView(index('infiltrated'));
    expect(useShow.getState().process.run).toBeGreaterThan(0);
    useShow.getState().setView(index('section'));
    expect(useShow.getState().process.run).toBe(0);
  });

  it('applies a layout’s own separation and section on the layouts view', () => {
    useShow.getState().setView(index('layouts'));
    const thrust = VARIANTS.findIndex((v) => v.id === 'thrust');
    useShow.getState().setVariant(thrust);
    expect(useShow.getState().layout).toBe('thrust');
    expect(useShow.getState().targets.pull).toBe(VARIANTS[thrust].pull);
  });

  it('pulls the camera back for a big layout and brings it in again', () => {
    useShow.getState().setView(index('layouts'));
    useShow.getState().setVariant(VARIANTS.findIndex((v) => v.id === 'nested'));
    expect(useShow.getState().cameraMove.zoom).toBeGreaterThan(1);
    useShow.getState().setVariant(0);
    expect(useShow.getState().cameraMove.zoom).toBe(1);
  });

  it('goes back to the plain journal when leaving the layouts view', () => {
    useShow.getState().setView(index('layouts'));
    useShow.getState().setVariant(3);
    useShow.getState().setView(0);
    expect(useShow.getState().layout).toBe('journal');
  });

  it('only shows fluid when the section is open and the male is spinning fast', () => {
    useShow.getState().setView(index('overview'));
    useShow.getState().toggleSpin();
    expect(useShow.getState().targets.flow).toBe(0);
    useShow.getState().toggleSection();
    expect(useShow.getState().targets.flow).toBe(1);
  });

  it('keeps the bearing scene on screen until the sweep to the drilling act swaps it', () => {
    useShow.getState().setView(index('steer'));
    let s = useShow.getState();
    expect(s.builtAct).toBe('bearing');
    expect(s.targets.path).toBe(1);
    s.layoutBuilt(s.layout, 'drilling');
    expect(useShow.getState().builtAct).toBe('drilling');
  });

  it('slides or rotates on the steer view, and separates the drilling motor its own way', () => {
    useShow.getState().setView(index('steer'));
    useShow.getState().setRotary(1);
    expect(useShow.getState().targets.rotary).toBe(1);
    useShow.getState().toggleSeparate();
    expect(useShow.getState().targets.pull).toBe(1.2);
  });

  it('starts straight on a drilling view from a link', () => {
    useShow.getState().startAt(index('bit'));
    expect(useShow.getState().builtAct).toBe('drilling');
  });

  it('stops the tour when the visitor takes over', () => {
    useShow.getState().startTour();
    useShow.getState().next();
    expect(useShow.getState().touring).toBe(false);
  });
});
