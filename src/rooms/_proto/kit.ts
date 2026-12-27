import {
  AmbientLight,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  type Scene,
} from 'three';
import type { ActionState, Point } from '../../core/actions';
import { moveToWorld } from '../../core/iso';
import type { Room, RoomContext } from '../../core/room';
import { createGhost } from '../entrance/ghost';

/** Throwaway prototype kit (DIT-1066): palette 3g blocks and a tiny walker. */
const PALETTE = {
  sky: 0x9cc8e8,
  skyLight: 0xb6d8f0,
  skyPale: 0xdcecf8,
  cream: 0xfaf1e4,
  sand: 0xf0e0c8,
  sandLight: 0xf3e5d0,
  petrol: 0x2e7d82,
  petrolDark: 0x1f5c63,
  petrolLight: 0xd4ebea,
  coral: 0xff9f8f,
  coralLight: 0xffc2b4,
  coralPale: 0xffe2da,
  wood: 0xdcb48c,
  plant: 0x86c9a6,
  cat: 0xffd59a,
  white: 0xffffff,
  glass: 0xf6fbff,
  gold: 0xd8b24a,
  night: 0x2a2548,
};

export const C: Record<keyof typeof PALETTE, number> = PALETTE;

interface Box {
  x: number;
  z: number;
  hw: number;
  hd: number;
}

export interface Kit {
  /** Box with its base at height y (default 0), centred on x/z. Solid boxes block the ghost. */
  box(
    size: [number, number, number],
    pos: [number, number, number],
    color: number,
    opts?: { solid?: boolean; emissive?: boolean; rotY?: number },
  ): Mesh;
  cyl(
    r: number,
    h: number,
    pos: [number, number, number],
    color: number,
    opts?: { solid?: boolean; emissive?: boolean; rTop?: number },
  ): Mesh;
  ball(
    r: number,
    pos: [number, number, number],
    color: number,
    opts?: { squash?: number; solid?: boolean; emissive?: boolean },
  ): Mesh;
  /** Flat layer on the floor (rug, mat). */
  flat(
    w: number,
    d: number,
    x: number,
    z: number,
    color: number,
    y: number,
  ): Mesh;
  /** Blocks the ghost without drawing anything. */
  block(x: number, z: number, w: number, d: number): void;
  root: Group;
}

export interface ProtoSpec {
  /** Floor size along x and z. */
  w: number;
  d: number;
  /** Floor tiles (a, b) and the two wall colours (left, right). */
  floor: [number, number];
  wallL: number;
  wallR: number;
  wallH?: number;
  ambient: [number, number]; // colour, intensity
  sun: [number, number]; // colour, intensity
  start: Point;
  /** Extra scene objects (furniture). Coordinates are world x/z, the floor is centred on 0. */
  build(kit: Kit): void;
}

const SPEED = 3.6;
const RADIUS = 0.35;

export function createProtoRoom(spec: ProtoSpec): Room {
  let scene: Scene | null = null;
  let ctx: RoomContext | null = null;
  let root: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let pos: Point = { ...spec.start };
  let heading = Math.PI;
  let time = 0;
  const boxes: Box[] = [];
  const hx = spec.w / 2;
  const hz = spec.d / 2;

  const blocked = (x: number, z: number) => {
    if (x < -hx + RADIUS || x > hx - RADIUS) return true;
    if (z < -hz + RADIUS || z > hz - RADIUS) return true;
    return boxes.some(
      (b) =>
        Math.abs(x - b.x) < b.hw + RADIUS && Math.abs(z - b.z) < b.hd + RADIUS,
    );
  };

  return {
    mount(context) {
      ctx = context;
      scene = context.scene;
      const group = new Group();
      root = group;
      const lit = (color: number, emissive?: boolean) =>
        emissive
          ? new MeshBasicMaterial({ color })
          : new MeshLambertMaterial({ color });
      const kit: Kit = {
        root: group,
        box(size, p, color, opts = {}) {
          const m = new Mesh(
            new BoxGeometry(...size),
            lit(color, opts.emissive),
          );
          m.position.set(p[0], p[1] + size[1] / 2, p[2]);
          if (opts.rotY) m.rotation.y = opts.rotY;
          group.add(m);
          if (opts.solid) kit.block(p[0], p[2], size[0], size[2]);
          return m;
        },
        cyl(r, h, p, color, opts = {}) {
          const m = new Mesh(
            new CylinderGeometry(opts.rTop ?? r, r, h, 20),
            lit(color, opts.emissive),
          );
          m.position.set(p[0], p[1] + h / 2, p[2]);
          group.add(m);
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
          group.add(m);
          if (opts.solid) kit.block(p[0], p[2], r * 2, r * 2);
          return m;
        },
        flat(w, d, x, z, color, y) {
          const m = new Mesh(
            new PlaneGeometry(w, d).rotateX(-Math.PI / 2),
            lit(color),
          );
          m.position.set(x, y, z);
          group.add(m);
          return m;
        },
        block(x, z, w, d) {
          boxes.push({ x, z, hw: w / 2, hd: d / 2 });
        },
      };

      // Floor tiles, alternating cream/sand.
      const tiles = 1;
      for (let i = -hx; i < hx; i += tiles)
        for (let j = -hz; j < hz; j += tiles) {
          const odd = (Math.floor(i) + Math.floor(j)) % 2 !== 0;
          kit.flat(
            tiles,
            tiles,
            i + tiles / 2,
            j + tiles / 2,
            odd ? spec.floor[0] : spec.floor[1],
            0,
          );
        }
      kit.box([spec.w + 0.3, 0.3, spec.d + 0.3], [0, -0.34, 0], C.skyLight);

      // Two back walls (far from the camera) with light cap and skirting.
      const wh = spec.wallH ?? 2.8;
      kit.box([0.2, wh, spec.d], [-hx - 0.1, 0, 0], spec.wallL);
      kit.box([spec.w + 0.4, wh, 0.2], [-0.2, 0, -hz - 0.1], spec.wallR);
      kit.box([0.28, 0.12, spec.d + 0.1], [-hx - 0.1, wh, 0], C.skyPale);
      kit.box([spec.w + 0.5, 0.12, 0.28], [-0.2, wh, -hz - 0.1], C.skyPale);
      kit.box([0.08, 0.2, spec.d], [-hx + 0.04, 0, 0], C.petrolDark);
      kit.box([spec.w, 0.2, 0.08], [0, 0, -hz + 0.04], C.petrolDark);

      spec.build(kit);
      scene.add(root);

      const lights = new Group();
      lights.add(new AmbientLight(spec.ambient[0], spec.ambient[1]));
      const sun = new DirectionalLight(spec.sun[0], spec.sun[1]);
      sun.position.set(4, 9, 6);
      lights.add(sun);
      lights.name = 'proto-lights';
      scene.add(lights);

      ghost = createGhost();
      ghost.position.set(pos.x, 0, pos.z);
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xffffff }),
      );
      marker.position.y = 0.03;
      marker.visible = false;
      scene.add(ghost, marker);

      context.setCameraBounds(null);
      context.setCameraFocus({ x: 0, z: 0 }, true);
    },

    update(dt, actions: ActionState) {
      if (!ghost || !ctx || !marker) return;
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
          marker.position.set(target.x, 0.03, target.z);
        }
      }
      if (dx !== 0 || dz !== 0) {
        const step = SPEED * dt;
        const nx = pos.x + dx * step;
        const nz = pos.z + dz * step;
        let moved = false;
        if (!blocked(nx, nz)) {
          pos = { x: nx, z: nz };
          moved = true;
        } else if (!blocked(nx, pos.z)) {
          pos = { x: nx, z: pos.z };
          moved = true;
        } else if (!blocked(pos.x, nz)) {
          pos = { x: pos.x, z: nz };
          moved = true;
        }
        if (!moved && target) {
          ctx.clearTarget();
          marker.visible = false;
        }
        heading = Math.atan2(dx, dz);
      }
      ghost.position.set(pos.x, 0.18 + Math.sin(time * 2.4) * 0.04, pos.z);
      ghost.rotation.y = heading;
    },

    unmount() {
      for (const o of [
        root,
        ghost,
        marker,
        scene?.getObjectByName('proto-lights'),
      ]) {
        if (!o) continue;
        o.traverse((c) => {
          if (c instanceof Mesh) {
            c.geometry.dispose();
            (c.material as MeshBasicMaterial).dispose();
          }
        });
        scene?.remove(o);
      }
      root = ghost = marker = null;
      scene = null;
      ctx = null;
      boxes.length = 0;
    },

    teleport(point) {
      pos = { ...point };
    },

    debugState() {
      return { ghost: { x: pos.x, z: pos.z } };
    },
  };
}

// ---- furniture ------------------------------------------------------------

/** Sofa facing -z (towards the back wall at -z) by default; `facing` rotates in quarter turns. */
export function sofa(
  k: Kit,
  x: number,
  z: number,
  len: number,
  color: number,
  facing: 'north' | 'south' | 'east' | 'west',
): void {
  // Built facing north (the seat looks to -z, back at +z); quarter-turn via a group.
  const g = new Group();
  const prev = k.root;
  const add = (m: Mesh) => {
    prev.remove(m);
    g.add(m);
  };
  add(k.box([len, 0.35, 1], [0, 0, 0], color));
  add(k.box([len, 0.55, 0.28], [0, 0.35, 0.36], color));
  add(k.box([0.26, 0.3, 0.72], [-len / 2 + 0.13, 0.35, -0.1], color));
  add(k.box([0.26, 0.3, 0.72], [len / 2 - 0.13, 0.35, -0.1], color));
  add(k.box([len - 0.6, 0.12, 0.7], [0, 0.35, -0.1], C.coralPale));
  const turn = {
    north: 0,
    east: -Math.PI / 2,
    south: Math.PI,
    west: Math.PI / 2,
  }[facing];
  g.rotation.y = turn;
  g.position.set(x, 0, z);
  prev.add(g);
  const swap = facing === 'east' || facing === 'west';
  k.block(x, z, swap ? 1 : len, swap ? len : 1);
}

/** TV on a stand against a wall, screen facing +z (north wall) or +x (west wall). */
export function tv(
  k: Kit,
  x: number,
  z: number,
  wall: 'north' | 'west',
  width = 1.8,
  screen = C.petrolDark,
): void {
  const g = new Group();
  const hold = (m: Mesh) => {
    k.root.remove(m);
    g.add(m);
  };
  hold(k.box([width + 0.12, width * 0.6 + 0.12, 0.12], [0, 0.75, 0], C.white));
  hold(
    k.box([width, width * 0.6, 0.06], [0, 0.78, 0.07], screen, {
      emissive: true,
    }),
  );
  hold(k.box([0.5, 0.08, 0.3], [0, 0.7, 0.05], C.white));
  // A pastel glow bar so the screen reads as "on".
  hold(
    k.box(
      [width * 0.7, 0.05, 0.02],
      [0, 0.78 + width * 0.3 - 0.2, 0.1],
      C.coralLight,
      { emissive: true },
    ),
  );
  g.position.set(x, 0, z);
  g.rotation.y = wall === 'north' ? 0 : Math.PI / 2;
  k.root.add(g);
}

export function lowboard(
  k: Kit,
  x: number,
  z: number,
  w: number,
  d: number,
  color = C.wood,
): void {
  k.box([w, 0.5, d], [x, 0, z], color, { solid: true });
  k.box([w - 0.2, 0.06, d + 0.02], [x, 0.5, z], C.white);
}

export function snacks(k: Kit, x: number, y: number, z: number): void {
  k.cyl(0.22, 0.06, [x, y, z], C.white);
  k.ball(0.07, [x - 0.08, y + 0.06, z], C.cat);
  k.ball(0.07, [x + 0.08, y + 0.06, z + 0.04], C.coral);
  k.ball(0.07, [x, y + 0.06, z - 0.08], C.plant);
  k.cyl(0.1, 0.18, [x + 0.45, y, z + 0.1], C.coralLight, { rTop: 0.13 });
}

export function plant(k: Kit, x: number, z: number, s = 1): void {
  k.cyl(0.25 * s, 0.4 * s, [x, 0, z], C.coral, { solid: true, rTop: 0.3 * s });
  k.ball(0.38 * s, [x, 0.35 * s, z], C.plant);
  k.ball(0.26 * s, [x + 0.12 * s, 0.7 * s, z - 0.05 * s], C.plant);
}

export function floorLamp(k: Kit, x: number, z: number, shade = C.coral): void {
  k.cyl(0.2, 0.05, [x, 0, z], C.petrolDark, { solid: true });
  k.cyl(0.04, 1.6, [x, 0, z], C.petrolDark);
  k.cyl(0.3, 0.4, [x, 1.5, z], shade, { rTop: 0.18, emissive: true });
}

export function shelf(
  k: Kit,
  x: number,
  z: number,
  w: number,
  h: number,
  along: 'x' | 'z',
): void {
  const sz: [number, number, number] =
    along === 'x' ? [w, h, 0.4] : [0.4, h, w];
  k.box(sz, [x, 0, z], C.wood, { solid: true });
  const colors = [C.coral, C.sky, C.plant, C.cat, C.petrol, C.coralLight];
  const rows = Math.floor(h / 0.5);
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < Math.floor(w / 0.35); i++) {
      const o = -w / 2 + 0.25 + i * 0.35;
      const pos: [number, number, number] =
        along === 'x'
          ? [x + o, 0.15 + r * 0.5, z + 0.12]
          : [x + 0.12, 0.15 + r * 0.5, z + o];
      k.box(
        along === 'x' ? [0.22, 0.32, 0.2] : [0.2, 0.32, 0.22],
        pos,
        colors[(i + r * 2) % colors.length] ?? C.coral,
      );
    }
}

export function window(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  along: 'x' | 'z',
): void {
  const s = (a: number, b: number): [number, number, number] =>
    along === 'x' ? [a, b, 0.22] : [0.22, b, a];
  k.box(s(w + 0.2, h + 0.2), [x, y - 0.1, z], C.white);
  k.box(
    s(w, h).map((v, i) =>
      i === 2 || (along === 'z' && i === 0) ? v + 0.02 : v,
    ) as [number, number, number],
    [x, y, z],
    C.glass,
    { emissive: true },
  );
  k.box(s(0.07, h), [x, y, z], C.white);
  k.box(s(w, 0.07), [x, y + h / 2, z], C.white);
}

export function frame(
  k: Kit,
  x: number,
  y: number,
  z: number,
  along: 'x' | 'z',
  color = C.coralLight,
): void {
  const s = (a: number, b: number): [number, number, number] =>
    along === 'x' ? [a, b, 0.06] : [0.06, b, a];
  k.box(s(0.9, 0.65), [x, y, z], C.wood);
  k.box(s(0.74, 0.5), [x, y + 0.08, z], color, { emissive: true });
}
