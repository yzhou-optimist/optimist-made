import { describe, expect, it } from 'vitest';
import { box } from '../geometry/profiles';
import { Vector3 } from 'three';
import type { Tile } from '../geometry/tiles';
import { corners, tileBuffers } from './meshes';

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

describe('tileBuffers', () => {
  const tile: Tile = {
    position: [0, 0, -0.0105], normal: [0, 0, 1], tangent: [1, 0, 0], order: 0.5, thin: false,
    corners: [[0, 0, 0], [0.05, 0, 0], [0.06, 0.04, 0], [0.01, 0.04, 0]],
  };
  const faceNormal = (b: ReturnType<typeof tileBuffers>, i: number, index: Uint32Array) => {
    const p = (k: number) => new Vector3().fromArray(b.position, index[i * 3 + k] * 3);
    return new Vector3().crossVectors(p(1).sub(p(0)), p(2).sub(p(0))).normalize();
  };

  it('costs a rhomb 2 face triangles, plus 8 wall triangles drawn only in section', () => {
    const b = tileBuffers([tile]);
    expect(b.faces).toBe(2);
    expect(b.walls).toBe(8);
  });

  it('faces the running face along the tile normal and every wall outward, whichever way the corners run', () => {
    for (const corners of [tile.corners, [...tile.corners].reverse()]) {
      const b = tileBuffers([{ ...tile, corners }]);
      for (let i = 0; i < b.faces; i++) expect(faceNormal(b, i, b.faceIndex).z).toBeCloseTo(1, 6);
      const centre = new Vector3(0.03, 0.02, 0);
      for (let i = 0; i < b.walls; i++) {
        const k = b.wallIndex[i * 3] * 3, out = new Vector3(b.position[k] - centre.x, b.position[k + 1] - centre.y, 0);
        expect(faceNormal(b, i, b.wallIndex).dot(out)).toBeGreaterThan(0);
      }
    }
  });
});
