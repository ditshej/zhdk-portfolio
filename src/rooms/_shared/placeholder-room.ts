import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  type Scene,
} from 'three';
import type { ActionState } from '../../core/actions';
import { moveToWorld } from '../../core/iso';
import type { Room, RoomContext } from '../../core/room';

export interface PlaceholderOptions {
  floorColor: number;
  cubeColor: number;
  cubeAltColor: number;
  /** Test only: interact opens this book (default theme), the glasses key opens it with the `leviathan` theme. */
  book?: string;
  /** Test only: a tap target is kept inside the room and followed even without input (like the entrance walker). */
  storedRoute?: boolean;
}

const SPEED = 4; // world units per second
const LIMIT = 5; // half size of the floor
const REACHED = 0.05;

/** Test-only room: coloured floor and a cube that follows the shared actions. */
export function createPlaceholderRoom(options: PlaceholderOptions): Room {
  let scene: Scene | null = null;
  let ctx: RoomContext | null = null;
  let floor: Mesh | null = null;
  let cube: Mesh | null = null;
  let marker: Mesh | null = null;
  let interactions = 0;
  let target: { x: number; z: number } | null = null;
  let route: { x: number; z: number } | null = null;

  const clamp = (v: number) => Math.max(-LIMIT, Math.min(LIMIT, v));

  return {
    mount(context) {
      ctx = context;
      scene = context.scene;
      floor = new Mesh(
        new PlaneGeometry(LIMIT * 2, LIMIT * 2).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: options.floorColor }),
      );
      cube = new Mesh(
        new BoxGeometry(1, 1, 1),
        new MeshBasicMaterial({ color: options.cubeColor }),
      );
      cube.position.set(0, 0.5, 0);
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xffffff }),
      );
      marker.position.y = 0.02;
      marker.visible = false;
      scene.add(floor, cube, marker);
    },

    update(dt, actions: ActionState) {
      if (!cube || !marker) return;
      if (options.book && (actions.interact || actions.glasses)) {
        ctx?.openBook(options.book, actions.glasses ? 'leviathan' : 'default');
        return;
      }
      interactions += actions.interact ? 1 : 0;
      (cube.material as MeshBasicMaterial).color.setHex(
        interactions % 2 === 0 ? options.cubeColor : options.cubeAltColor,
      );

      if (options.storedRoute && actions.target) route = { ...actions.target };
      target = options.storedRoute ? route : actions.target;
      const dir = moveToWorld(actions.move);
      if (dir.x !== 0 || dir.z !== 0) {
        // Keyboard movement wins over a pending target.
        cube.position.x = clamp(cube.position.x + dir.x * SPEED * dt);
        cube.position.z = clamp(cube.position.z + dir.z * SPEED * dt);
        ctx?.clearTarget();
        target = route = null;
      } else if (target) {
        const dx = target.x - cube.position.x;
        const dz = target.z - cube.position.z;
        const dist = Math.hypot(dx, dz);
        const step = SPEED * dt;
        if (dist <= Math.max(step, REACHED)) {
          cube.position.x = clamp(target.x);
          cube.position.z = clamp(target.z);
          ctx?.clearTarget();
          target = route = null;
        } else {
          cube.position.x = clamp(cube.position.x + (dx / dist) * step);
          cube.position.z = clamp(cube.position.z + (dz / dist) * step);
        }
      }
      marker.visible = target !== null;
      if (target) marker.position.set(target.x, 0.02, target.z);
    },

    unmount() {
      for (const mesh of [floor, cube, marker]) {
        if (!mesh) continue;
        scene?.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as MeshBasicMaterial).dispose();
      }
      floor = cube = marker = null;
      scene = null;
      ctx = null;
      target = route = null;
    },

    debugState() {
      return {
        cube: cube ? { x: cube.position.x, z: cube.position.z } : null,
        target,
        interactions,
      };
    },
  };
}
