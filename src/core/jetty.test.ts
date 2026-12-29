import { describe, expect, it } from 'vitest';
import { FLOWER_SEED, HOUSES, PARK } from '../rooms/entrance/config';
import { canStand, layoutPark } from './garden';
import {
  atJettyEnd,
  canStandOrJetty,
  FRESH_DWELL,
  JUMP_DWELL,
  jettyEnd,
  jettyLanding,
  jettySign,
  jettyWalkPath,
  jumpPoint,
  moveWithJetty,
  onJetty,
  splashPoint,
  stepDwell,
  WATER_LEVEL,
} from './jetty';
import { mirrorLayout } from './mirror';
import {
  blockers,
  clearRoomZone,
  houseSigns,
  welcomeSign,
} from '../rooms/mirror-garden/config';
import { followRoute, type RouteProgress } from './follow';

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

describe('jetty end and dwell', () => {
  it('knows when the walker stands at the water end, in both gardens', () => {
    expect(atJettyEnd(jettyEnd())).toBe(true);
    expect(atJettyEnd(jettyEnd(true), true)).toBe(true);
    expect(atJettyEnd(jettyEnd(true), false)).toBe(false);
    expect(atJettyEnd(jettyLanding())).toBe(false);
    expect(atJettyEnd({ x: jettyEnd().x + 0.2, z: jettyEnd().z })).toBe(true);
    expect(atJettyEnd({ x: jettyEnd().x + 0.5, z: jettyEnd().z })).toBe(false);
  });

  it('puts the sign behind the end of the deck', () => {
    const sign = jettySign();
    expect(sign.x).toBeLessThan(jettyEnd().x);
    expect(jettySign(true)).toEqual({ x: sign.z, z: sign.x });
  });

  it('is ready after the dwell time at the end', () => {
    let dwell = { time: 0, armed: true };
    let ready = false;
    let seconds = 0;
    while (!ready && seconds < 3) {
      ({ dwell, ready } = stepDwell(dwell, true, 0.1));
      seconds += 0.1;
    }
    expect(seconds).toBeGreaterThanOrEqual(JUMP_DWELL - 1e-9);
    expect(seconds).toBeLessThan(JUMP_DWELL + 0.15);
  });

  it('starts again when the walker leaves the end', () => {
    const half = stepDwell({ time: 0, armed: true }, true, JUMP_DWELL * 0.8);
    expect(half.ready).toBe(false);
    const away = stepDwell(half.dwell, false, 0.1);
    expect(away.dwell).toEqual({ time: 0, armed: true });
    expect(stepDwell(away.dwell, true, JUMP_DWELL * 0.8).ready).toBe(false);
  });

  it('does not jump again right after arriving at the end', () => {
    // Arrival by a jump, or the room opened directly: the ghost stands at the end.
    let state = FRESH_DWELL;
    for (let i = 0; i < 50; i++) {
      const r = stepDwell(state, true, 0.1);
      expect(r.ready).toBe(false);
      state = r.dwell;
    }
    // After a step away the jetty end counts again.
    state = stepDwell(state, false, 0.1).dwell;
    expect(stepDwell(state, true, JUMP_DWELL + 0.1).ready).toBe(true);
  });
});

describe('jump arc', () => {
  it('starts at the end of the deck and ends under the water of the pond', () => {
    for (const mirrored of [false, true]) {
      const layout = mirrored ? night : day;
      const start = jumpPoint(0, mirrored);
      const end = jettyEnd(mirrored);
      expect(Math.hypot(start.x - end.x, start.z - end.z)).toBeLessThan(1e-9);
      expect(start.y).toBeGreaterThan(0.16);
      const last = jumpPoint(1, mirrored);
      const { pond } = layout.plan;
      expect(Math.hypot(last.x - pond.x, last.z - pond.z)).toBeLessThan(
        pond.r - 1,
      );
      expect(last.y).toBeLessThan(WATER_LEVEL);
      expect(splashPoint(mirrored)).toEqual({ x: last.x, z: last.z });
    }
  });

  it('rises first, then falls, and goes straight out over the water', () => {
    const ys = Array.from({ length: 11 }, (_, i) => jumpPoint(i / 10).y);
    const top = Math.max(...ys);
    expect(top).toBeGreaterThan(ys[0] ?? 0);
    const peak = ys.indexOf(top);
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(10);
    for (let i = peak + 1; i < ys.length; i++)
      expect(ys[i]).toBeLessThan(ys[i - 1] ?? 0);
    const xs = Array.from({ length: 11 }, (_, i) => jumpPoint(i / 10).x);
    for (let i = 1; i < xs.length; i++)
      expect(xs[i]).toBeLessThan(xs[i - 1] ?? 0);
  });

  it('is mirrored with the park and clamps t', () => {
    const a = jumpPoint(0.4);
    const b = jumpPoint(0.4, true);
    expect(b).toEqual({ x: a.z, z: a.x, y: a.y });
    expect(jumpPoint(-1)).toEqual(jumpPoint(0));
    expect(jumpPoint(2)).toEqual(jumpPoint(1));
  });
});

describe('jettyWalkPath', () => {
  it('reaches the deck over its land end', () => {
    for (const [layout, mirrored] of [
      [day, false],
      [night, true],
    ] as const) {
      const from = layout.start;
      const to = jettyEnd(mirrored);
      const route = jettyWalkPath(layout, from, to, mirrored);
      expect(route.at(-1)).toEqual(to);
      expect(route).toContainEqual(jettyLanding(mirrored));
      // Every waypoint can be stood on (land or deck).
      for (const p of route)
        expect(canStandOrJetty(layout, p, mirrored)).toBe(true);
    }
  });

  it('goes straight along the deck, and off it over the landing', () => {
    const end = jettyEnd();
    const mid = { x: 0, z: -5 };
    expect(jettyWalkPath(day, end, mid)).toEqual([mid]);
    const off = jettyWalkPath(day, end, day.start);
    expect(off[0]).toEqual(jettyLanding());
    expect(off.at(-1)).toBeDefined();
  });

  it('is the plain land path between two points on land', () => {
    const a = day.start;
    const b = { x: 2, z: 6 };
    expect(jettyWalkPath(day, a, b)).toEqual(jettyWalkPath(day, a, b, false));
  });

  it('leaves the living room towards the jetty with coarse steps', () => {
    const base = clearRoomZone(night);
    const signs = [
      welcomeSign(),
      ...houseSigns(base, (p) => canStand(base, p)),
    ];
    const solid = { ...base, trees: [...base.trees, ...blockers(signs)] };
    for (const step of [0.05, 0.12, 0.25]) {
      let pos = { x: -2.5, z: 3.2 };
      const goal = jettyEnd(true);
      const route = jettyWalkPath(solid, pos, goal, true);
      expect(route.length).toBeGreaterThan(0);
      let progress: RouteProgress = { index: 0 };
      for (let i = 0; i < 4000; i++) {
        const next = followRoute(route, progress, pos, step);
        progress = next.progress;
        if (!next.want) break;
        pos = moveWithJetty(solid, pos, next.want, true);
      }
      expect(Math.hypot(pos.x - goal.x, pos.z - goal.z)).toBeLessThan(0.4);
    }
  });
});
