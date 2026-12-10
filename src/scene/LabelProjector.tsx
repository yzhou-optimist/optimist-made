import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { runtime } from './runtime';

const p = new Vector3();
/** labels this close to the right edge flip to point left */
const FLIP_MARGIN = 170;
/** labels wait this long after they appear, so they do not flash past during a camera move, ms */
const SETTLE = 1200;

/**
 * Pins the HTML labels (src/ui/Labels.tsx) to points on the model.
 * Each frame: take the label's point on the male or female, convert to world space, project it to the screen,
 * then move the DOM node there with a CSS transform. Writing styles directly avoids re-rendering React every frame.
 */
export function LabelProjector() {
  useFrame(({ camera, size }) => {
    const now = performance.now();
    for (const label of runtime.labels) {
      const node = label.side === 'male' ? runtime.nodes.male : runtime.nodes.female;
      if (!node) continue;
      node.localToWorld(p.copy(label.at)).project(camera);
      const x = (p.x * 0.5 + 0.5) * size.width;
      const y = (-p.y * 0.5 + 0.5) * size.height;
      const visible = runtime.cameraProgress > 0.85 && p.z < 1 && now - label.born > SETTLE && !runtime.morphing;
      label.el.classList.toggle('flip', x > size.width - FLIP_MARGIN);
      label.el.style.opacity = visible ? '1' : '0';
      label.el.style.transform = `translate(${x}px, ${y}px)`;
    }
  });
  return null;
}
