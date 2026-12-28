import { describe, expect, it, vi } from 'vitest';
import {
  BufferGeometry,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  type Material,
  type Object3D,
} from 'three';
import { buildPark, disposeTree } from './scene';
import { layoutPark } from '../../core/garden';
import { FLOWER_SEED, HOUSES, PARK } from './config';

function materialsOf(root: Object3D): Set<Material> {
  const set = new Set<Material>();
  root.traverse((o) => {
    if (o instanceof Mesh || o instanceof InstancedMesh)
      for (const m of ([] as Material[]).concat(o.material)) set.add(m);
  });
  return set;
}

describe('buildPark', () => {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  const park = buildPark(layout);

  it('puts all bushes in one InstancedMesh', () => {
    const inst: InstancedMesh[] = [];
    park.traverse((o) => {
      if (o instanceof InstancedMesh && o.count === layout.bushes.length)
        inst.push(o);
    });
    expect(layout.bushes.length).toBeGreaterThan(0);
    expect(inst.length).toBeGreaterThanOrEqual(1);
  });

  it('shares materials: few distinct ones', () => {
    // Houses own 5 materials and trees 2 each (they fade one by one); the rest is shared.
    expect(materialsOf(park).size).toBeLessThanOrEqual(
      layout.houses.length * 5 + layout.trees.length * 2 + 20,
    );
  });

  it('disposes shared resources without error, twice', () => {
    expect(() => {
      disposeTree(park);
      disposeTree(park);
    }).not.toThrow();
  });
});

describe('disposeTree with lines', () => {
  it('disposes the geometry and material of LineSegments once', () => {
    const geo = new BufferGeometry();
    const mat = new LineBasicMaterial();
    const g = new Group();
    g.add(new LineSegments(geo, mat), new LineSegments(geo, mat));
    const gs = vi.spyOn(geo, 'dispose');
    const ms = vi.spyOn(mat, 'dispose');
    disposeTree(g);
    expect(gs).toHaveBeenCalledTimes(1);
    expect(ms).toHaveBeenCalledTimes(1);
  });
});

describe('benches', () => {
  it('use two merged geometries shared by all benches', () => {
    const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
    const geos = new Set<object>();
    buildPark(layout).traverse((o) => {
      if (o instanceof Mesh && o.geometry.type === 'BufferGeometry')
        geos.add(o.geometry);
    });
    expect(PARK.benches.length).toBeGreaterThan(1);
    expect(geos.size).toBe(2);
  });
});
