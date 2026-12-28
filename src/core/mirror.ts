import type { Point } from './actions';
import {
  canStand,
  inHouse,
  type ParkHouse,
  type ParkLayout,
  type ParkPlan,
} from './garden';

/**
 * Mirroring the park left/right, as the visitor sees it. The camera looks along
 * (-1, -1), so the plane that splits the picture into left and right is the
 * plane x = z: a mirrored point has its x and z swapped. Pure: no DOM, no WebGL.
 */
export function mirrorPoint(p: Point): Point {
  return { x: p.z, z: p.x };
}

/** A yaw (radians, measured from +z towards +x) after mirroring. */
export const mirrorYaw = (yaw: number): number => Math.PI / 2 - yaw;

const mirrorCircle = <T extends Point>(c: T): T => ({
  ...c,
  ...mirrorPoint(c),
});

/** The plan of the park, mirrored. */
export function mirrorPlan(plan: ParkPlan): ParkPlan {
  return {
    ...plan,
    entranceAngle: mirrorYaw(plan.entranceAngle),
    path: plan.path.map(mirrorPoint),
    pond: mirrorCircle(plan.pond),
    hills: plan.hills.map(mirrorCircle),
    benches: plan.benches.map((b) => ({
      at: mirrorPoint(b.at),
      rotationY: mirrorYaw(b.rotationY),
    })),
  };
}

function mirrorHouse(h: ParkHouse): ParkHouse {
  const mirrored: ParkHouse = {
    ...h,
    ...mirrorPoint(h),
    angle: mirrorYaw(h.angle),
    rotationY: mirrorYaw(h.rotationY),
    door: mirrorPoint(h.door),
    approach: mirrorPoint(h.approach),
    anchor: mirrorPoint(h.anchor),
  };
  // The doors of the mirror side never open.
  delete mirrored.targetRoom;
  return mirrored;
}

/**
 * The whole park layout, mirrored left/right: houses, paths, pond, hills,
 * trees, bushes and flowers all lie mirrored to the original. The mirror of
 * the mirror is the original.
 */
export function mirrorLayout(layout: ParkLayout): ParkLayout {
  return {
    plan: mirrorPlan(layout.plan),
    houses: layout.houses.map(mirrorHouse),
    mainPath: layout.mainPath.map(mirrorPoint),
    branches: layout.branches.map((b) => b.map(mirrorPoint)),
    gate: {
      at: mirrorPoint(layout.gate.at),
      rotationY: mirrorYaw(layout.gate.rotationY),
    },
    start: mirrorPoint(layout.start),
    trees: layout.trees.map(mirrorCircle),
    bushes: layout.bushes.map(mirrorPoint),
    flowers: layout.flowers.map(mirrorCircle),
  };
}

/**
 * The lantern posts along the paths: every `every`-th point of the main path,
 * set `side` to the left or right in turn, and one next to the approach of every
 * door. Spots that would stand in a tree or a house are left out.
 */
export function lanternSpots(
  layout: ParkLayout,
  every = 5,
  side = 1.6,
): Point[] {
  const free = (p: Point) =>
    canStand(layout, p, 0.2) && !layout.houses.some((h) => inHouse(h, p, 0.3));
  const out: Point[] = [];
  const path = layout.mainPath;
  for (let i = every; i < path.length - 2; i += every) {
    const a = path[i - 1] as Point;
    const b = path[i + 1] as Point;
    const p = path[i] as Point;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const s = (i / every) % 2 === 0 ? side : -side;
    // Perpendicular to the path direction.
    const q = {
      x: p.x - ((b.z - a.z) / len) * s,
      z: p.z + ((b.x - a.x) / len) * s,
    };
    if (free(q)) out.push(q);
  }
  for (const h of layout.houses) {
    // Beside the spot in front of the door, away from the branch path.
    const dx = h.door.x - h.approach.x;
    const dz = h.door.z - h.approach.z;
    const len = Math.hypot(dx, dz) || 1;
    const q = {
      x: h.approach.x - (dz / len) * 1.5,
      z: h.approach.z + (dx / len) * 1.5,
    };
    if (free(q)) out.push(q);
  }
  return out;
}
