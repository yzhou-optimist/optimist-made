import { describe, expect, it } from 'vitest';
import { box } from '../geometry/profiles';
import { corners } from './meshes';

describe('corners', () => {
  it('finds the four corners of a box', () => {
    expect(corners(box(0.3, 0.4, -1, 1))).toEqual([0, 1, 2, 3]);
  });

  it('treats a finely stepped arc as one smooth curve', () => {
    const arc = Array.from({ length: 31 }, (_, i) => {
      const a = (-0.5 + i / 30) * Math.PI * 0.5;
      return [0.5 * Math.cos(a), 0.5 * Math.sin(a)] as [number, number];
    });
    // close it through the axis side: only the two ends of the arc and the two inner points are corners
    expect(corners([...arc, [0.1, arc[30][1]], [0.1, arc[0][1]]])).toHaveLength(4);
  });
});
