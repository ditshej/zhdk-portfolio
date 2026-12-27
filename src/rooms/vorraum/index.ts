import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { ActionState, Point } from '../../core/actions';
import {
  doorNear,
  layoutPark,
  moveWalker,
  routeToHouse,
} from '../../core/garden';
import { moveToWorld } from '../../core/iso';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import { FLOWER_SEED, HOUSES, PARK } from './config';
import { createGhost } from './ghost';
import { hidingHouses } from '../../core/occlusion';
import { buildPark, disposeTree, setHouseOpacity } from './scene';

const SPEED = 4; // world units per second
const REACHED = 0.05;
const FADE_OPACITY = 0.3; // a house that hides the ghost
const FADE_SPEED = 5; // opacity change per second
const TURN = 14; // how fast the ghost turns to its walking direction

function createVorraum(): Room {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  let ctx: RoomContext | null = null;
  let garden: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let pos: Point = layout.start;
  let heading = layout.gate.rotationY;
  let target: Point | null = null;
  let nearHouse: number | null = null;
  let time = 0;
  const opacity = layout.houses.map(() => 1);

  return {
    mount(context) {
      ctx = context;
      pos = layout.start;
      opacity.fill(1);
      heading = layout.gate.rotationY;
      garden = buildPark(layout);
      ghost = createGhost();
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xff9f8f }),
      );
      marker.position.y = 0.06;
      marker.visible = false;
      context.scene.add(garden, ghost, marker);
      ghost.position.set(pos.x, 0, pos.z);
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
        // Keyboard movement wins over a pending target.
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
        const next = moveWalker(layout, pos, want);
        const moved = Math.hypot(next.x - pos.x, next.z - pos.z);
        if (moved > 1e-4) {
          const goal = Math.atan2(next.x - pos.x, next.z - pos.z);
          const diff = Math.atan2(
            Math.sin(goal - heading),
            Math.cos(goal - heading),
          );
          heading += diff * Math.min(1, TURN * dt);
        }
        // Blocked by a wall or a tree: give up on the target instead of pushing on.
        if (target && moved < step * 0.1) {
          ctx.clearTarget();
          target = null;
        }
        pos = next;
      }

      ghost.position.set(pos.x, 0.05 + 0.04 * Math.sin(time * 4), pos.z);
      ghost.rotation.y = heading;
      marker.visible = target !== null;
      if (target) marker.position.set(target.x, 0.06, target.z);

      // Door hint: shown only while the ghost stands at a door. The door stays closed.
      const house = doorNear(layout, pos);
      const index = house?.index ?? null;
      if (index !== nearHouse) {
        nearHouse = index;
        const titleKey = house ? HOUSES[house.index]?.titleKey : undefined;
        ctx.setNotice(titleKey ? [titleKey, 'vorraum.doorClosed'] : null);
      }
      // Houses between the camera and the ghost fade out, then fade back in.
      const hiding = hidingHouses(layout.houses, pos);
      opacity.forEach((o, i) => {
        const goal = hiding.includes(i) ? FADE_OPACITY : 1;
        const next =
          o +
          Math.sign(goal - o) * Math.min(Math.abs(goal - o), FADE_SPEED * dt);
        if (next === o || !garden) return;
        opacity[i] = next;
        setHouseOpacity(garden, i, next);
      });
      ctx.setCameraFocus(pos);
    },

    unmount() {
      for (const o of [garden, ghost, marker]) {
        if (!o) continue;
        o.removeFromParent();
        disposeTree(o);
      }
      ctx?.setNotice(null);
      garden = ghost = marker = null;
      ctx = null;
      target = null;
      nearHouse = null;
    },

    debugState() {
      return {
        ghost: { x: pos.x, z: pos.z },
        target,
        nearHouse,
        houseOpacity: [...opacity],
        houses: layout.houses.map((h) => ({
          title: h.titleKey,
          door: h.door,
          approach: h.approach,
        })),
        entrance: { gate: layout.gate.at, start: layout.start },
        routes: layout.houses.map((h) => routeToHouse(layout, h.index)),
      };
    },
  };
}

export const vorraum: RoomModule = {
  id: 'vorraum',
  titleKey: 'room.vorraum.title',
  create: createVorraum,
};
