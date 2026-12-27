import {
  AmbientLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
} from 'three';
import type { ActionState, Point } from '../../core/actions';
import { toLocal, type House } from '../../core/garden';
import { moveToWorld } from '../../core/iso';
import { hidingHouses } from '../../core/occlusion';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import type { TranslationKey } from '../../i18n';
import { createGhost } from '../vorraum/ghost';
import {
  buildGate,
  buildHouse,
  disposeTree,
  setHouseOpacity,
  sun,
} from '../vorraum/scene';
import { HOUSES } from '../vorraum/config';

const SPEED = 4;
const RADIUS = 0.35;
const REACHED = 0.05;
const FADE_OPACITY = 0.3;
const FADE_SPEED = 5;
const TURN = 14;

/** Everything a prototype variant has to say; the engine does the rest. */
export interface ProtoDef {
  id: string;
  titleKey: TranslationKey;
  /** One per entry of `HOUSES` (same order). */
  houses: House[];
  start: Point;
  /** Y rotation of the ghost at the start. */
  heading: number;
  gate: { at: Point; rotationY: number; width: number };
  /** Terrain only: true where the ghost may stand. Houses are added by the engine. */
  walkable(p: Point): boolean;
  /** Ground height under a point (terraces). Default 0. */
  heightAt?(p: Point): number;
  /** Ground, paths, plants, water... everything except houses, gate and ghost. */
  build(): Group;
  /** Waypoints (about 4 apart) from the start to the approach of house 0, for tests. */
  route: Point[];
}

const inHouse = (h: House, q: Point): boolean => {
  const { u, v } = toLocal(h, q);
  return (
    Math.abs(u) < h.depth / 2 + RADIUS - 1e-9 &&
    Math.abs(v) < h.width / 2 + RADIUS - 1e-9
  );
};

function createProtoRoom(def: ProtoDef): Room {
  if (def.houses.length !== HOUSES.length) {
    throw new Error(`${def.id}: needs ${HOUSES.length} houses`);
  }
  const ok = (p: Point): boolean =>
    def.walkable(p) && !def.houses.some((h) => inHouse(h, p));
  const heightAt = (p: Point) => def.heightAt?.(p) ?? 0;

  let ctx: RoomContext | null = null;
  let world: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let pos: Point = def.start;
  let heading = def.heading;
  let y = 0;
  let target: Point | null = null;
  let nearHouse: number | null = null;
  let time = 0;
  const opacity = def.houses.map(() => 1);

  return {
    mount(context) {
      ctx = context;
      pos = def.start;
      heading = def.heading;
      y = heightAt(pos);
      opacity.fill(1);
      world = new Group();
      world.add(new AmbientLight(0xffffff, 1.6), sun(), def.build());
      def.houses.forEach((h) => {
        const g = buildHouse(h);
        g.position.y = heightAt({ x: h.x, z: h.z });
        world?.add(g);
      });
      world.add(buildGate(def.gate.at, def.gate.rotationY, def.gate.width));
      ghost = createGhost();
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xff9f8f }),
      );
      marker.visible = false;
      context.scene.add(world, ghost, marker);
      ghost.position.set(pos.x, y, pos.z);
      ghost.rotation.y = heading;
      context.setCameraFocus(pos, true);
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost || !marker) return;
      time += dt;
      const step = SPEED * dt;
      const dir = moveToWorld(actions.move);
      let want: Point | null = null;
      target = actions.target;
      if (dir.x !== 0 || dir.z !== 0) {
        ctx.clearTarget();
        target = null;
        want = { x: pos.x + dir.x * step, z: pos.z + dir.z * step };
      } else if (target) {
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= Math.max(step, REACHED)) {
          want = target;
          ctx.clearTarget();
          target = null;
        } else {
          want = {
            x: pos.x + (dx / dist) * step,
            z: pos.z + (dz / dist) * step,
          };
        }
      }
      if (want) {
        // Try the move, then sliding along x or z.
        const next =
          [want, { x: want.x, z: pos.z }, { x: pos.x, z: want.z }].find(ok) ??
          pos;
        const moved = Math.hypot(next.x - pos.x, next.z - pos.z);
        if (moved > 1e-4) {
          const goal = Math.atan2(next.x - pos.x, next.z - pos.z);
          const diff = Math.atan2(
            Math.sin(goal - heading),
            Math.cos(goal - heading),
          );
          heading += diff * Math.min(1, TURN * dt);
        }
        if (target && moved < step * 0.1) {
          ctx.clearTarget();
          target = null;
        }
        pos = next;
      }

      y += (heightAt(pos) - y) * Math.min(1, 14 * dt);
      ghost.position.set(pos.x, y + 0.05 + 0.04 * Math.sin(time * 4), pos.z);
      ghost.rotation.y = heading;
      marker.visible = target !== null;
      if (target)
        marker.position.set(target.x, heightAt(target) + 0.06, target.z);

      // Door hint, as in the real Vorraum.
      let near: House | null = null;
      let best = 1;
      for (const h of def.houses) {
        const d = Math.hypot(pos.x - h.door.x, pos.z - h.door.z);
        if (d <= best) {
          best = d;
          near = h;
        }
      }
      const index = near?.index ?? null;
      if (index !== nearHouse) {
        nearHouse = index;
        const titleKey = near ? HOUSES[near.index]?.titleKey : undefined;
        ctx.setNotice(titleKey ? [titleKey, 'vorraum.doorClosed'] : null);
      }
      const hiding = hidingHouses(def.houses, pos);
      opacity.forEach((o, i) => {
        const goal = hiding.includes(i) ? FADE_OPACITY : 1;
        const next =
          o +
          Math.sign(goal - o) * Math.min(Math.abs(goal - o), FADE_SPEED * dt);
        if (next === o || !world) return;
        opacity[i] = next;
        setHouseOpacity(world, i, next);
      });
      ctx.setCameraFocus(pos);
    },

    unmount() {
      for (const o of [world, ghost, marker]) {
        if (!o) continue;
        o.removeFromParent();
        disposeTree(o);
      }
      ctx?.setNotice(null);
      world = ghost = marker = null;
      ctx = null;
      target = null;
      nearHouse = null;
    },

    debugState() {
      return {
        ghost: { x: pos.x, z: pos.z },
        target,
        nearHouse,
        houses: def.houses.map((h) => ({
          title: h.titleKey,
          door: h.door,
          approach: h.approach,
        })),
        route: def.route,
      };
    },
  };
}

export function protoRoom(def: ProtoDef): RoomModule {
  return {
    id: def.id,
    titleKey: def.titleKey,
    create: () => createProtoRoom(def),
  };
}

/** Titles of the five houses, for the variants. */
export const houseTitles = HOUSES.map((h) => h.titleKey);
