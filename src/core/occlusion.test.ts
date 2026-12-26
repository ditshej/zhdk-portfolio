import { describe, expect, it } from 'vitest';
import { layoutGarden } from './garden';
import { hidingHouses, houseHidesPoint } from './occlusion';

const layout = layoutGarden(
  Array.from({ length: 5 }, (_, i) => ({ titleKey: `h${i}` })),
);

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
    expect(hidingHouses(layout.houses, layout.entrance.start)).toEqual([]);
  });
  it('hides the ghost at the door of project 1', () => {
    const h = layout.houses[0];
    if (!h) throw new Error('no house');
    expect(hidingHouses(layout.houses, h.approach)).toContain(0);
  });
});
