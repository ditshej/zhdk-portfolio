import { describe, expect, it } from 'vitest';
import { WALKER_RADIUS, canStand, layoutPark } from '../../core/garden';
import { approachSpot, infoInFront } from '../../core/infopoints';
import { jettyEnd, jettyLanding } from '../../core/jetty';
import { mirrorLayout } from '../../core/mirror';
import { findPath } from '../../core/pathfind';
import { FLOWER_SEED, HOUSES, PARK } from '../entrance/config';
import {
  FURNITURE,
  HOUSE_SIGN_TEXT,
  blockers,
  clearRoomZone,
  houseSigns,
  welcomeSign,
} from './config';
import { en } from '../../i18n/en';

const layout = clearRoomZone(
  mirrorLayout(layoutPark(PARK, HOUSES, FLOWER_SEED)),
);
const signs = [
  welcomeSign(),
  ...houseSigns(layout, (p) => canStand(layout, p)),
];
const solid = { ...layout, trees: [...layout.trees, ...blockers(signs)] };
const infoPoints = [...FURNITURE, ...signs];
const tight = (p: { x: number; z: number }) =>
  canStand(solid, p, WALKER_RADIUS + 0.06);

describe('living room and signs', () => {
  it('has six pieces of furniture, a welcome sign and a sign at every house', () => {
    expect(FURNITURE.map((f) => f.id).sort()).toEqual(
      ['beanbag', 'lamp', 'shelf', 'sofa', 'table', 'tv'].sort(),
    );
    expect(signs).toHaveLength(1 + HOUSES.length);
    expect(HOUSE_SIGN_TEXT.length).toBeGreaterThanOrEqual(HOUSES.length);
  });

  it('has a text for every sign and card', () => {
    for (const f of FURNITURE) {
      expect(en[f.title].length).toBeGreaterThan(0);
      expect(en[f.text].length).toBeGreaterThan(0);
    }
    for (const s of signs) {
      expect(en[s.text].length).toBeGreaterThan(0);
      expect(en[s.board].length).toBeGreaterThan(0);
    }
  });

  it('leaves a free spot in front of every info point that the ghost can walk to from the jetty', () => {
    const from = jettyLanding(true);
    for (const ip of infoPoints) {
      const spot = approachSpot(ip, tight, from);
      expect(spot, ip.id).not.toBeNull();
      if (!spot) continue;
      const route = findPath(tight, from, spot.pos, {
        radius: solid.plan.radius,
      });
      const last = route.at(-1) ?? from;
      expect(
        Math.hypot(last.x - spot.pos.x, last.z - spot.pos.z),
        ip.id,
      ).toBeLessThan(0.05);
      // Standing there and looking at it, the info point is in front.
      expect(infoInFront(infoPoints, spot.pos, spot.heading)?.id).toBe(ip.id);
    }
  });

  it('keeps the jetty end and its landing free', () => {
    expect(canStand(solid, jettyLanding(true))).toBe(true);
    // The deck end lies over the water; the ghost starts there, away from every info point.
    expect(infoInFront(infoPoints, jettyEnd(true), 0)).toBeNull();
  });

  it('puts no piece of furniture on another', () => {
    for (const a of FURNITURE)
      for (const b of FURNITURE) {
        if (a.id >= b.id) continue;
        const overlap =
          Math.abs(a.x - b.x) < a.hx + b.hx &&
          Math.abs(a.z - b.z) < a.hz + b.hz;
        expect(overlap, `${a.id}/${b.id}`).toBe(false);
      }
  });
});
