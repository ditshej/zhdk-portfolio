import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { canStand, layoutPark } from './garden';
import {
  canStandOrJetty,
  jettyEnd,
  jettyLanding,
  moveWithJetty,
  onJetty,
} from './jetty';
import { mirrorLayout } from './mirror';

const day = layoutPark(PARK, HOUSES, FLOWER_SEED);
const night = mirrorLayout(day);

describe('jetty', () => {
  it('mirrors the jetty end and the landing with the park', () => {
    expect(jettyEnd(true)).toEqual({ x: jettyEnd().z, z: jettyEnd().x });
    expect(jettyLanding(true)).toEqual({
      x: jettyLanding().z,
      z: jettyLanding().x,
    });
  });

  it('ends over the water of the pond and starts on land', () => {
    for (const [layout, mirrored] of [
      [day, false],
      [night, true],
    ] as const) {
      const { pond } = layout.plan;
      const end = jettyEnd(mirrored);
      expect(Math.hypot(end.x - pond.x, end.z - pond.z)).toBeLessThan(pond.r);
      expect(canStand(layout, end)).toBe(false);
      expect(onJetty(end, mirrored)).toBe(true);
      expect(canStand(layout, jettyLanding(mirrored))).toBe(true);
    }
  });

  it('is on the deck only inside the deck', () => {
    expect(onJetty({ x: 0, z: -5 })).toBe(true);
    expect(onJetty({ x: 0, z: -3 })).toBe(false);
    expect(onJetty({ x: 5, z: -5 })).toBe(false);
    // The mirrored deck is not at the original place.
    expect(onJetty({ x: 0, z: -5 }, true)).toBe(false);
    expect(onJetty({ x: -5, z: 0 }, true)).toBe(true);
  });

  it('walks over the water on the deck, but not beside it', () => {
    const end = jettyEnd(true);
    expect(canStandOrJetty(night, end, true)).toBe(true);
    const along = moveWithJetty(night, end, { x: end.x, z: end.z + 1 }, true);
    expect(along).toEqual({ x: end.x, z: end.z + 1 });
    const aside = moveWithJetty(night, end, { x: end.x + 2, z: end.z }, true);
    expect(aside).toEqual(end);
  });
});
