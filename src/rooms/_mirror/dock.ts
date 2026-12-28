import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
} from 'three';
import type { Point } from '../../core/actions';
import { canStand, WALKER_RADIUS, type ParkLayout } from '../../core/garden';
import { PARK } from '../entrance/palette';

/** DIT-1068: the jetty into the pond (same place in the Entrance and the mirror garden). */
export const DOCK = {
  z: -5,
  /** Land end of the deck (the pond shore is at x = 0.7). */
  shoreX: 1.9,
  /** Water end of the deck. */
  endX: -3.0,
  half: 0.7,
  /** Height of the deck top. */
  deck: 0.16,
} as const;

/** Where the ghost stands to jump. */
export const DOCK_END: Point = { x: DOCK.endX + 0.45, z: DOCK.z };
/** Where the ghost lands in the water. */
export const WATER_POINT: Point = { x: DOCK.endX - 1.7, z: DOCK.z + 0.1 };
/** Waypoint on land in front of the jetty. */
export const DOCK_ENTRY: Point = { x: DOCK.shoreX + 0.3, z: DOCK.z };
/** Foot of the "Jump" sign (logic coordinates). */
export const JUMP_SIGN_AT: Point = { x: DOCK.endX + 0.1, z: DOCK.z - 0.95 };

/** True when the walker (centre) is on the deck. */
export function onDock(p: Point): boolean {
  return (
    p.x >= DOCK.endX + 0.35 &&
    p.x <= DOCK.shoreX + 0.3 &&
    Math.abs(p.z - DOCK.z) <= DOCK.half - 0.25
  );
}

/** The ghost stands at the end of the jetty. */
export function atDockEnd(p: Point): boolean {
  return onDock(p) && p.x < DOCK.endX + 0.9;
}

/** Like `moveWalker`, but the jetty is walkable even over the water. */
export function dockMove(
  layout: ParkLayout,
  from: Point,
  want: Point,
  ok: (p: Point) => boolean = () => true,
  radius = WALKER_RADIUS,
): Point {
  return (
    [want, { x: want.x, z: from.z }, { x: from.x, z: want.z }].find(
      (q) => (canStand(layout, q, radius) || onDock(q)) && ok(q),
    ) ?? from
  );
}

/** The jetty: wooden planks in the trunk colour on posts. Logic coordinates. */
export function buildDock(): Group {
  const g = new Group();
  const wood = new MeshLambertMaterial({ color: PARK.trunk });
  const dark = new MeshLambertMaterial({ color: 0xc9a07a });
  const length = DOCK.shoreX - DOCK.endX;
  const step = 0.3;
  const count = Math.floor(length / step);
  const plank = new BoxGeometry(step - 0.04, 0.1, DOCK.half * 2);
  for (let i = 0; i < count; i++) {
    const m = new Mesh(plank, i % 2 ? wood : dark);
    m.position.set(DOCK.endX + step / 2 + i * step, DOCK.deck - 0.05, DOCK.z);
    g.add(m);
  }
  // Two long beams under the planks.
  for (const side of [-1, 1]) {
    const beam = new Mesh(new BoxGeometry(length, 0.08, 0.1), dark);
    beam.position.set(
      (DOCK.endX + DOCK.shoreX) / 2,
      DOCK.deck - 0.14,
      DOCK.z + side * (DOCK.half - 0.12),
    );
    g.add(beam);
  }
  // Posts in the water and a taller bollard at each end corner.
  const post = new CylinderGeometry(0.07, 0.08, 0.9, 8);
  const bollard = new CylinderGeometry(0.08, 0.09, 0.55, 8);
  for (const side of [-1, 1]) {
    for (let x = DOCK.endX + 0.1; x < 0.5; x += 1.5) {
      const p = new Mesh(post, wood);
      p.position.set(x, -0.2, DOCK.z + side * (DOCK.half - 0.12));
      g.add(p);
    }
    const b = new Mesh(bollard, wood);
    b.position.set(DOCK.endX + 0.1, DOCK.deck + 0.2, DOCK.z + side * 0.58);
    g.add(b);
  }
  return g;
}
