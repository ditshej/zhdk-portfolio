import { describe, expect, it } from 'vitest';
import {
  placeNamed,
  standBefore,
  BEACH_HALF,
  CHASE,
  FIGURE_RADIUS,
  ROOM_RADIUS,
  chasePose,
  chaseState,
  clearDistance,
  forward,
  fromShore,
  isSea,
  moodAt,
  shoreDistance,
  spotNear,
  stepChase,
  stepFigure,
  terrainAt,
  type Figure,
  type Obstacle,
  type Spot,
} from './leviathan';

const idle = { x: 0, y: 0 };
const start: Figure = { x: 0, z: 0, heading: 0 };

describe('land and sea', () => {
  it('splits the room along the diagonal', () => {
    expect(terrainAt({ x: -10, z: -10 })).toBe('land');
    expect(terrainAt({ x: 10, z: 10 })).toBe('sea');
    expect(terrainAt({ x: 5, z: -5 })).toBe('beach');
    expect(terrainAt({ x: 0, z: 0 })).toBe('beach');
  });

  it('has the beach between land and sea', () => {
    expect(terrainAt(fromShore(-BEACH_HALF - 0.1, 3))).toBe('land');
    expect(terrainAt(fromShore(-BEACH_HALF + 0.1, 3))).toBe('beach');
    expect(terrainAt(fromShore(BEACH_HALF + 0.1, 3))).toBe('sea');
  });

  it('is the same for every point along the beach', () => {
    for (const v of [-30, -5, 0, 12, 30]) {
      expect(shoreDistance(fromShore(7, v))).toBeCloseTo(7);
      expect(isSea(fromShore(7, v))).toBe(true);
      expect(isSea(fromShore(-7, v))).toBe(false);
    }
  });

  it('makes the mood stormy on the sea and sunny on the island', () => {
    expect(moodAt(fromShore(-20, 0))).toBe(0);
    expect(moodAt(fromShore(25, 0))).toBe(1);
    const mid = moodAt(fromShore(5, 0));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});

describe('movement', () => {
  it('walks forward in the looking direction and backward slower', () => {
    const north = stepFigure(start, { x: 0, y: 1 }, 1);
    expect(north.x).toBeCloseTo(0);
    expect(north.z).toBeCloseTo(4);
    const east = stepFigure(
      { ...start, heading: Math.PI / 2 },
      { x: 0, y: 1 },
      1,
    );
    expect(east.x).toBeCloseTo(4);
    expect(east.z).toBeCloseTo(0, 5);
    const back = stepFigure(start, { x: 0, y: -1 }, 1);
    expect(back.z).toBeCloseTo(-2.4);
  });

  it('turns with left and right without moving', () => {
    const right = stepFigure(start, { x: 1, y: 0 }, 0.5);
    expect(right.heading).toBeLessThan(0);
    expect(right.x).toBe(0);
    expect(right.z).toBe(0);
    const left = stepFigure(start, { x: -1, y: 0 }, 0.5);
    expect(left.heading).toBeGreaterThan(0);
    expect(left.x).toBe(0);
    expect(stepFigure(start, idle, 1)).toEqual(start);
  });

  it('keeps the heading within one turn', () => {
    let f = start;
    for (let i = 0; i < 600; i++) f = stepFigure(f, { x: -1, y: 0 }, 0.05);
    expect(Math.abs(f.heading)).toBeLessThanOrEqual(Math.PI);
  });

  it('is faster on the boat', () => {
    const at = fromShore(10, 0);
    const f = stepFigure({ ...at, heading: 0 }, { x: 0, y: 1 }, 1);
    expect(Math.hypot(f.x - at.x, f.z - at.z)).toBeCloseTo(6);
  });

  it('never leaves the room', () => {
    let f: Figure = { x: 0, z: 0, heading: Math.PI / 4 };
    for (let i = 0; i < 2000; i++) f = stepFigure(f, { x: 0, y: 1 }, 0.1);
    expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(ROOM_RADIUS);
  });

  it('is stopped by obstacles', () => {
    const rock: Obstacle = { x: 0, z: 3, r: 1 };
    let f = start;
    for (let i = 0; i < 100; i++)
      f = stepFigure(f, { x: 0, y: 1 }, 0.1, [rock]);
    expect(Math.hypot(f.x - rock.x, f.z - rock.z)).toBeGreaterThanOrEqual(
      rock.r + FIGURE_RADIUS - 1e-6,
    );
  });
});

describe('chase camera', () => {
  it('stands behind the walker at its heading', () => {
    const f: Figure = { x: 3, z: 4, heading: Math.PI / 2 };
    const pose = chasePose(f, chaseState(f));
    // Looking along +x: the camera sits at smaller x, higher up.
    expect(pose.position[0]).toBeCloseTo(3 - CHASE.distance);
    expect(pose.position[2]).toBeCloseTo(4);
    expect(pose.position[1]).toBeCloseTo(CHASE.height);
    expect(pose.target[0]).toBeGreaterThan(3);
    const dir = forward(f.heading);
    expect(dir.x).toBeCloseTo(1);
  });

  it('moves in when an obstacle is between walker and camera', () => {
    const f: Figure = { x: 0, z: 0, heading: 0 };
    const tree: Obstacle = { x: 0, z: -3, r: 0.5 };
    expect(clearDistance(f, 0, [])).toBe(CHASE.distance);
    const near = clearDistance(f, 0, [tree]);
    expect(near).toBeLessThan(CHASE.distance);
    expect(near).toBeGreaterThanOrEqual(0);
    // An obstacle beside the line or in front does not count.
    expect(clearDistance(f, 0, [{ x: 4, z: -3, r: 0.5 }])).toBe(CHASE.distance);
    expect(clearDistance(f, 0, [{ x: 0, z: 3, r: 0.5 }])).toBe(CHASE.distance);
    let s = chaseState(f);
    for (let i = 0; i < 120; i++) s = stepChase(s, f, [tree], 1 / 60);
    expect(s.distance).toBeLessThan(CHASE.distance);
    const pose = chasePose(f, s);
    expect(Math.abs(pose.position[2])).toBeLessThan(3);
  });

  it('keeps the settled camera out of every obstacle, also close to a tree', () => {
    // Walker 0.95 in front of a tree (crown radius 1.1), looking away from it.
    const tree: Obstacle = { x: 0, z: 0.95, r: 1.1 };
    const f: Figure = { x: 0, z: 0, heading: 0 };
    const obstacles = [tree, { x: 3, z: -4, r: 1.5 }];
    let s = chaseState(f);
    for (let i = 0; i < 300; i++) s = stepChase(s, f, obstacles, 1 / 60);
    const [x, y, z] = chasePose(f, s).position;
    // Above the crown (top at 3.4) or outside of its circle.
    const outside = obstacles.every((o) => Math.hypot(x - o.x, z - o.z) >= o.r);
    expect(outside || y > 3.4).toBe(true);
    // A trunk-sized obstacle right behind the walker pulls the camera in to the walker.
    const behind: Obstacle = { x: 0, z: -1.2, r: 0.5 };
    expect(clearDistance(f, 0, [behind])).toBeLessThan(1);
  });

  it('follows without jumps while the walker runs and turns', () => {
    const rocks: Obstacle[] = [{ x: 6, z: 6, r: 1 }];
    let f: Figure = { x: 0, z: 0, heading: 0 };
    let s = chaseState(f);
    let last = chasePose(f, s).position;
    let worst = 0;
    for (let i = 0; i < 600; i++) {
      const turn = i % 200 < 100 ? 1 : -1;
      f = stepFigure(f, { x: turn, y: 1 }, 1 / 60, rocks);
      s = stepChase(s, f, rocks, 1 / 60);
      const p = chasePose(f, s).position;
      worst = Math.max(worst, Math.hypot(p[0] - last[0], p[2] - last[2]));
      last = p;
    }
    expect(worst).toBeLessThan(0.5);
  });

  it('lets the heading catch up softly', () => {
    const f: Figure = { x: 0, z: 0, heading: 1 };
    let s = chaseState({ ...f, heading: 0 });
    s = stepChase(s, f, [], 1 / 60);
    expect(s.heading).toBeGreaterThan(0);
    expect(s.heading).toBeLessThan(1);
    for (let i = 0; i < 300; i++) s = stepChase(s, f, [], 1 / 60);
    expect(s.heading).toBeCloseTo(1, 3);
  });
});

describe('spots', () => {
  const spots: Spot[] = [
    { id: 'a', x: 0, z: 0, reach: 2 },
    { id: 'b', x: 10, z: 0, reach: 2 },
  ];

  it('finds the spot the walker stands close to', () => {
    expect(spotNear(spots, { x: 1, z: 1 })?.id).toBe('a');
    expect(spotNear(spots, { x: 9, z: -1 })?.id).toBe('b');
  });

  it('finds nothing far from the spots', () => {
    expect(spotNear(spots, { x: 5, z: 0 })).toBeNull();
    expect(spotNear(spots, { x: 0, z: 2.5 })).toBeNull();
    expect(spotNear([], { x: 0, z: 0 })).toBeNull();
  });

  it('takes the nearest when reaches overlap', () => {
    const near: Spot[] = [
      { id: 'far', x: 3, z: 0, reach: 5 },
      { id: 'close', x: 1, z: 0, reach: 5 },
    ];
    expect(spotNear(near, { x: 0, z: 0 })?.id).toBe('close');
  });
});

describe('standBefore', () => {
  it('stands the given distance away on the side of `from`, looking at the target', () => {
    const target = { x: 2, z: 3 };
    const f = standBefore(target, { x: 2, z: 13 }, 1.9);
    expect(f.x).toBeCloseTo(2);
    expect(f.z).toBeCloseTo(4.9);
    // Looking along -z: heading is pi (forward = (sin, cos)).
    expect(Math.abs(f.heading)).toBeCloseTo(Math.PI);
  });

  it('looks at the target from any side', () => {
    const target = { x: -4, z: 1 };
    const f = standBefore(target, { x: 5, z: -6 }, 2);
    expect(Math.hypot(f.x - target.x, f.z - target.z)).toBeCloseTo(2);
    const dx = Math.sin(f.heading);
    const dz = Math.cos(f.heading);
    expect(f.x + dx * 2).toBeCloseTo(target.x);
    expect(f.z + dz * 2).toBeCloseTo(target.z);
  });
});

describe('placeNamed', () => {
  const places = { shaman: 1 };
  it('finds own entries only', () => {
    expect(placeNamed(places, 'shaman')).toBe(1);
    for (const name of [
      'nowhere',
      'constructor',
      'toString',
      '__proto__',
      '',
    ]) {
      expect(placeNamed(places, name)).toBeNull();
    }
    expect(placeNamed(places, undefined)).toBeNull();
    expect(placeNamed(places, null)).toBeNull();
  });
});
