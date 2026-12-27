import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Object3D,
  type Scene,
} from 'three';
import type { ActionState, Point } from '../../core/actions';
import {
  canStand,
  createRng,
  FLOWER_RADIUS,
  layoutPark,
  type Flower,
  type ParkLayout,
  type ParkPlan,
} from '../../core/garden';
import { moveToWorld } from '../../core/iso';
import type { Room, RoomContext } from '../../core/room';
import { C, type Kit } from '../_proto/kit';
import { FLOWER_SEED, HOUSES, PARK as BASE_PLAN } from '../entrance/config';
import { createGhost } from '../entrance/ghost';
import {
  applyShadowFlags,
  bench as parkBench,
  buildPark,
  bushes,
  createShadow,
  disposeTree,
  flowerMeshes,
  pathLine,
  setSunShadows,
  tree as parkTree,
  SHADOW_Y,
} from '../entrance/scene';
import { buildSignposts } from '../entrance/signpost';

/** DIT-1068: throwaway "living room in the garden" prototypes. */

/** Centre of the living room in the park (world). */
export const ROOM_AT: Point = { x: -10.5, z: -8 };

/** The Entrance park with the pond and the path moved away from the room's spot. */
const PLAN: ParkPlan = {
  ...BASE_PLAN,
  path: BASE_PLAN.path.map((p, i) =>
    i === 6 ? { x: -3.5, z: -4 } : i === 7 ? { x: -3.5, z: -10 } : p,
  ),
  pond: { x: 2.5, z: -6, r: 3 },
  benches: [
    BASE_PLAN.benches[0] ?? { at: { x: -3.5, z: -0.3 }, rotationY: 0 },
    { at: { x: -1.2, z: -11 }, rotationY: Math.PI / 2 },
  ],
};
/** House 4 (index 3) is the living room now. */
const OTHER_HOUSES = HOUSES.filter((_, i) => i !== 3);

export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface GardenKit extends Kit {
  /** Group in world coordinates (park level), for trees and flowers. */
  world: Group;
  /** Local room position to world. */
  at(x: number, z: number): Point;
  /** A park tree (same shape and colours as the Entrance) at a local position. */
  tree(x: number, z: number, round?: boolean): void;
  /** A park bush. */
  bush(x: number, z: number): void;
  /** Park bench at a local position. */
  bench(x: number, z: number, rotationY: number): void;
  /** Park flowers scattered in a local rectangle (never overlapping). */
  flowers(r: Rect, count: number, seed?: number): void;
  /** A path (same sand as the park path) along local points. */
  path(points: readonly Point[], width?: number): void;
  /** Box without collision (default kit boxes are non-solid, this is just an alias for clarity). */
  glass(
    size: [number, number, number],
    pos: [number, number, number],
    opacity?: number,
  ): Mesh;
  /** Floor tiles (cream/sand) over a rect at height y. */
  tiles(r: Rect, y: number, a?: number, b?: number): void;
  /** Soft-edged flat pad (fades out to the grass). */
  softPad(r: Rect, color: number, y: number): void;
}

export interface GardenSpec {
  /** Footprint of the room (centred on ROOM_AT). Plants are cleared inside `clear`. */
  room: { w: number; d: number };
  /** Area that is cleared of park plants (local rect, default: the room plus 0.6). */
  clear?: Rect;
  /** Local start position of the ghost (default: the park gate). */
  start?: Point;
  build(k: GardenKit): void;
}

const SPEED = 4;
const RADIUS = 0.35;
const inRect = (r: Rect, p: Point, margin: number) =>
  Math.abs(p.x - r.x) < r.w / 2 + margin &&
  Math.abs(p.z - r.z) < r.d / 2 + margin;

export function createGardenRoom(spec: GardenSpec): Room {
  let ctx: RoomContext | null = null;
  let scene: Scene | null = null;
  let garden: Group | null = null;
  let ghost: Group | null = null;
  let shadow: Mesh | null = null;
  let marker: Mesh | null = null;
  let layout: ParkLayout | null = null;
  let pos: Point = { x: 0, z: 0 };
  let heading = 0;
  let time = 0;
  let shadowsOn = true;
  const blocks: { x: number; z: number; hw: number; hd: number }[] = [];

  const blocked = (p: Point) =>
    !layout ||
    !canStand(layout, p, RADIUS) ||
    blocks.some(
      (b) =>
        Math.abs(p.x - b.x) < b.hw + RADIUS &&
        Math.abs(p.z - b.z) < b.hd + RADIUS,
    );

  return {
    mount(context) {
      ctx = context;
      scene = context.scene;
      blocks.length = 0;
      const base = layoutPark(PLAN, OTHER_HOUSES, FLOWER_SEED);
      const clear: Rect = spec.clear ?? {
        x: 0,
        z: 0,
        w: spec.room.w,
        d: spec.room.d,
      };
      const world = (p: Point): Point => ({
        x: p.x - ROOM_AT.x,
        z: p.z - ROOM_AT.z,
      });
      const margin = 0.7;
      const keep = (p: Point, extra = 0) =>
        !inRect(clear, world(p), margin + extra);
      layout = {
        ...base,
        trees: base.trees.filter((t) => keep(t, t.r)),
        bushes: base.bushes.filter((b) => keep(b, 1)),
        flowers: base.flowers.filter((f) => keep(f)),
      };
      garden = buildPark(layout);
      const posts = buildSignposts(
        layout.signposts,
        (i) => `House ${i < 3 ? i + 1 : i + 2}`,
      );
      garden.add(posts.group);

      const roomRoot = new Group();
      roomRoot.position.set(ROOM_AT.x, 0, ROOM_AT.z);
      garden.add(roomRoot);
      const lit = (color: number, emissive?: boolean) =>
        emissive
          ? new MeshBasicMaterial({ color })
          : new MeshLambertMaterial({ color });
      let treeIndex = 1000;
      const kit: GardenKit = {
        root: roomRoot,
        world: garden,
        at: (x, z) => ({ x: x + ROOM_AT.x, z: z + ROOM_AT.z }),
        box(size, p, color, opts = {}) {
          const m = new Mesh(
            new BoxGeometry(...size),
            lit(color, opts.emissive),
          );
          m.position.set(p[0], p[1] + size[1] / 2, p[2]);
          if (opts.rotY) m.rotation.y = opts.rotY;
          roomRoot.add(m);
          if (opts.solid) kit.block(p[0], p[2], size[0], size[2]);
          return m;
        },
        cyl(r, h, p, color, opts = {}) {
          const m = new Mesh(
            new CylinderGeometry(opts.rTop ?? r, r, h, 20),
            lit(color, opts.emissive),
          );
          m.position.set(p[0], p[1] + h / 2, p[2]);
          roomRoot.add(m);
          if (opts.solid) kit.block(p[0], p[2], r * 2, r * 2);
          return m;
        },
        ball(r, p, color, opts = {}) {
          const m = new Mesh(
            new SphereGeometry(r, 16, 12),
            lit(color, opts.emissive),
          );
          m.scale.y = opts.squash ?? 1;
          m.position.set(p[0], p[1] + r * (opts.squash ?? 1), p[2]);
          roomRoot.add(m);
          if (opts.solid) kit.block(p[0], p[2], r * 2, r * 2);
          return m;
        },
        flat(w, d, x, z, color, y) {
          const m = new Mesh(
            new PlaneGeometry(w, d).rotateX(-Math.PI / 2),
            lit(color),
          );
          m.position.set(x, y, z);
          m.userData['flat'] = true;
          roomRoot.add(m);
          return m;
        },
        block(x, z, w, d) {
          const p = kit.at(x, z);
          blocks.push({ x: p.x, z: p.z, hw: w / 2, hd: d / 2 });
        },
        tree(x, z, round = true) {
          const p = kit.at(x, z);
          garden?.add(parkTree(p, round, treeIndex++));
          blocks.push({ x: p.x, z: p.z, hw: 0.6, hd: 0.6 });
        },
        bush(x, z) {
          const p = kit.at(x, z);
          garden?.add(bushes([p]));
        },
        bench(x, z, rotationY) {
          garden?.add(parkBench(kit.at(x, z), rotationY));
        },
        flowers(r, count, seed = 7) {
          const rng = createRng(seed);
          const placed: Flower[] = [];
          for (let n = 0; n < count * 6 && placed.length < count; n++) {
            const x = r.x + (rng() - 0.5) * r.w;
            const z = r.z + (rng() - 0.5) * r.d;
            const gap = FLOWER_RADIUS * 2.2;
            if (placed.some((f) => Math.hypot(f.x - x, f.z - z) < gap))
              continue;
            placed.push({
              ...kit.at(x, z),
              species: Math.floor(rng() * 4),
              scale: 0.8 + rng() * 0.5,
            });
          }
          // Lift above the park flowers (y 0.05) so both can coexist.
          for (const m of flowerMeshes(placed)) {
            m.position.y += 0.001;
            garden?.add(m);
          }
        },
        path(points, width = 1.8) {
          const g = pathLine(
            points.map((p) => kit.at(p.x, p.z)),
            width,
          );
          garden?.add(g);
        },
        glass(size, p, opacity = 0.28) {
          const m = new Mesh(
            new BoxGeometry(...size),
            new MeshLambertMaterial({
              color: C.glass,
              transparent: true,
              opacity,
              depthWrite: false,
            }),
          );
          m.position.set(p[0], p[1] + size[1] / 2, p[2]);
          m.userData['flat'] = true;
          roomRoot.add(m);
          return m;
        },
        tiles(r, y, a = C.cream, b = C.sandLight) {
          const x0 = r.x - r.w / 2;
          const z0 = r.z - r.d / 2;
          for (let i = 0; i < r.w; i++)
            for (let j = 0; j < r.d; j++) {
              const w = Math.min(1, r.w - i);
              const d = Math.min(1, r.d - j);
              kit.flat(
                w,
                d,
                x0 + i + w / 2,
                z0 + j + d / 2,
                (i + j) % 2 ? a : b,
                y,
              );
            }
        },
        softPad(r, color, y) {
          const size = 128;
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const c = canvas.getContext('2d');
          if (c) {
            const css = `#${color.toString(16).padStart(6, '0')}`;
            const g = c.createRadialGradient(64, 64, 22, 64, 64, 64);
            g.addColorStop(0, css);
            g.addColorStop(0.7, css);
            g.addColorStop(1, `${css}00`);
            c.fillStyle = g;
            c.fillRect(0, 0, size, size);
          }
          const map = new CanvasTexture(canvas);
          map.colorSpace = SRGBColorSpace;
          const m = new Mesh(
            new PlaneGeometry(r.w, r.d).rotateX(-Math.PI / 2),
            new MeshBasicMaterial({
              map,
              transparent: true,
              depthWrite: false,
            }),
          );
          m.position.set(r.x, y, r.z);
          roomRoot.add(m);
        },
      };
      spec.build(kit);
      applyShadowFlags(garden);
      setSunShadows(garden, shadowsOn);

      const start = spec.start ? kit.at(spec.start.x, spec.start.z) : null;
      pos = start ?? layout.start;
      heading = start ? 0 : layout.gate.rotationY;
      ghost = createGhost();
      ghost.position.set(pos.x, 0, pos.z);
      shadow = createShadow();
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xff9f8f }),
      );
      marker.position.y = 0.06;
      marker.visible = false;
      scene.add(garden, ghost, shadow, marker);
      context.setCameraBounds(layout.plan.radius + 1.4);
      context.setCameraFocus(pos, true);
    },

    setShadows(on) {
      shadowsOn = on;
      if (garden) setSunShadows(garden, on);
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost || !shadow || !marker) return;
      time += dt;
      let dx = 0;
      let dz = 0;
      const dir = moveToWorld(actions.move);
      const target = actions.target;
      if (dir.x !== 0 || dir.z !== 0) {
        dx = dir.x;
        dz = dir.z;
        if (target) ctx.clearTarget();
        marker.visible = false;
      } else if (target) {
        const tx = target.x - pos.x;
        const tz = target.z - pos.z;
        const dist = Math.hypot(tx, tz);
        if (dist < 0.08) {
          ctx.clearTarget();
          marker.visible = false;
        } else {
          dx = tx / dist;
          dz = tz / dist;
          marker.visible = true;
          marker.position.set(target.x, 0.06, target.z);
        }
      }
      if (dx !== 0 || dz !== 0) {
        const step = SPEED * dt;
        const want = { x: pos.x + dx * step, z: pos.z + dz * step };
        const next = [
          want,
          { x: want.x, z: pos.z },
          { x: pos.x, z: want.z },
        ].find((q) => !blocked(q));
        if (next) pos = next;
        else if (target) {
          ctx.clearTarget();
          marker.visible = false;
        }
        heading = Math.atan2(dx, dz);
      }
      const bob = 0.2 + Math.sin(time * 2.4) * 0.04;
      ghost.position.set(pos.x, bob, pos.z);
      ghost.rotation.y = heading;
      shadow.position.set(pos.x, SHADOW_Y, pos.z);
      ctx.setCameraFocus(pos);
    },

    unmount() {
      for (const o of [garden, ghost, shadow, marker] as (Object3D | null)[]) {
        if (!o) continue;
        disposeTree(o);
        scene?.remove(o);
      }
      garden = ghost = shadow = marker = null;
      scene = null;
      ctx = null;
      layout = null;
      blocks.length = 0;
    },

    teleport(point) {
      pos = { ...point };
    },

    debugState() {
      return { ghost: { x: pos.x, z: pos.z } };
    },
  };
}
