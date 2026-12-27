import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { layoutPark } from './garden';
import {
  hidingHouses,
  hidingTrees,
  houseHidesPoint,
  treeHidesPoint,
} from './occlusion';

const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);

describe('houseHidesPoint', () => {
  it('hides a ghost directly behind a house, seen from the camera', () => {
    const h = layout.houses[0];
    if (!h) throw new Error('no house');
    // Camera looks along (-1,-1): a point just "behind" the house centre.
    expect(houseHidesPoint(h, { x: h.x - 1.5, z: h.z - 1.5 })).toBe(true);
  });
  it('does not hide a ghost in front of the house or far to the side', () => {
    const h = layout.houses[0];
    if (!h) throw new Error('no house');
    expect(houseHidesPoint(h, { x: h.x + 5, z: h.z + 5 })).toBe(false);
    expect(houseHidesPoint(h, { x: h.x - 12, z: h.z + 12 })).toBe(false);
  });
  it('does not hide the ghost at the start behind the glass door', () => {
    expect(hidingHouses(layout.houses, layout.start)).toEqual([]);
  });
  it('hides the ghost at the door of project 1', () => {
    const h = layout.houses[0];
    if (!h) throw new Error('no house');
    expect(hidingHouses(layout.houses, h.approach)).toContain(0);
  });
});

describe('treeHidesPoint', () => {
  const tree = { x: 0, z: 0, r: 0.6, round: true };
  it('hides a ghost behind the crown, seen from the camera', () => {
    expect(treeHidesPoint(tree, { x: -1.5, z: -1.5 })).toBe(true);
    expect(hidingTrees([tree], { x: -1.5, z: -1.5 })).toEqual([0]);
  });
  it('does not hide a ghost in front of the tree or far to the side', () => {
    expect(treeHidesPoint(tree, { x: 3, z: 3 })).toBe(false);
    expect(treeHidesPoint(tree, { x: -6, z: 6 })).toBe(false);
    expect(treeHidesPoint(tree, { x: 6, z: -6 })).toBe(false);
  });
  it('does not hide a ghost too far behind to be under the crown', () => {
    expect(treeHidesPoint(tree, { x: -8, z: -8 })).toBe(false);
  });
  it('does not hide the ghost at the start', () => {
    expect(hidingTrees(layout.trees, layout.start)).toEqual([]);
  });
});
