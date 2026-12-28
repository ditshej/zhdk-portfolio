import {
  AdditiveBlending,
  AmbientLight,
  BufferAttribute,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Object3D,
} from 'three';
import type { ActionState, Point } from '../../core/actions';
import {
  canStand,
  createRng,
  FLOWER_RADIUS,
  layoutPark,
  WALKER_RADIUS,
  type Flower,
  type ParkLayout,
} from '../../core/garden';
import { followRoute, type RouteProgress } from '../../core/follow';
import { moveToWorld } from '../../core/iso';
import type { Room, RoomModule } from '../../core/room';
import {
  C,
  floorLamp,
  plant,
  shelf,
  snacks,
  sofa,
  type Kit,
} from '../_proto/kit';
import { FLOWER_SEED, HOUSES, PARK as PLAN } from '../entrance/config';
import { createGhost } from '../entrance/ghost';
import { PARK } from '../entrance/palette';
import {
  applyShadowFlags,
  bench as parkBench,
  buildPark,
  bushes,
  createShadow,
  disposeTree,
  flowerMeshes,
  setSunShadows,
  sun,
  tree as parkTree,
  SHADOW_Y,
} from '../entrance/scene';
import {
  buildDock,
  DOCK,
  DOCK_END,
  DOCK_ENTRY,
  dockMove,
  JUMP_SIGN_AT,
  onDock,
  WATER_POINT,
} from './dock';
import { createDockPlay, type DockPlay } from './play';
import { makeSign } from './sign';

/**
 * DIT-1068 prototype: the mirror garden. The same park, left and right swapped
 * (the logic runs in the normal park coordinates; the scene is flipped on x),
 * at night, with glowing signs that explain the real garden.
 */

const SPEED = 4;
const NIGHT_SKY = 0x0e1738;
const WARM = 0xffe3a3;
/** Centre of the open-air living room on the north shore of the pond (park coordinates). */
const LR: Point = { x: -3, z: -11.3 };
const LR_CLEAR = { w: 7, d: 5 };

/** What the mirror garden says about each real house (invented placeholder text). */
const EXPLAIN = [
  'In the real garden this is the first project: a small game about a lost key.',
  'In the real garden this is project two: a card game for rainy days.',
  'In the real garden this is project three: a tiny world on a postcard.',
  'In the real garden this is project four: the loud one. Turn the sound up.',
  'In the real garden this is project five: unfinished on purpose.',
];

function radialTexture(inner: string, outer: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  if (c) {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function nightGround(radius: number): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    const css = (h: number) => new Color(h).getStyle();
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    const solid = (radius + 3) / 80;
    g.addColorStop(0, css(0x2c4a63));
    g.addColorStop(solid, css(0x2c4a63));
    g.addColorStop(1, css(NIGHT_SKY));
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Warm glowing window panes on all four walls of a house (house frame: door at -z). */
function windows(h: ParkLayout['houses'][number]): Group {
  const g = new Group();
  g.position.set(h.x, 0, h.z);
  g.rotation.y = h.rotationY;
  const pane = new MeshBasicMaterial({ color: WARM });
  const geo = new PlaneGeometry(0.6, 0.65);
  const put = (x: number, z: number, rotY: number) => {
    const m = new Mesh(geo, pane);
    m.position.set(x, 1.55, z);
    m.rotation.y = rotY;
    g.add(m);
  };
  const hw = h.width / 2 + 0.012;
  const hd = h.depth / 2 + 0.012;
  for (const x of [-0.95, 0.95]) {
    put(x, -hd, Math.PI);
    put(x, hd, 0);
  }
  for (const z of [-0.6, 0.6]) {
    put(hw, z, Math.PI / 2);
    put(-hw, z, -Math.PI / 2);
  }
  return g;
}

function createMirrorGarden(): Room {
  let ctx: Parameters<Room['mount']>[0] | null = null;
  let world: Group | null = null;
  let mirror: Group | null = null;
  let ghost: Group | null = null;
  let shadow: Mesh | null = null;
  let marker: Mesh | null = null;
  let flies: Points | null = null;
  let play: DockPlay | null = null;
  let layout: ParkLayout | null = null;
  let pos: Point = { x: 0, z: 0 };
  let heading = 0;
  let time = 0;
  let dockLift = 0;
  let shadowsOn = true;
  let route: Point[] | null = null;
  let progress: RouteProgress = { index: 0 };
  let flyBase: Float32Array = new Float32Array(0);
  const blocks: { x: number; z: number; hw: number; hd: number }[] = [];
  const mx = (x: number) => -x; // display x of a park x (and back)

  const free = (p: Point) =>
    !blocks.some(
      (b) =>
        Math.abs(p.x - b.x) < b.hw + WALKER_RADIUS &&
        Math.abs(p.z - b.z) < b.hd + WALKER_RADIUS,
    );
  const walk = (from: Point, want: Point): Point =>
    layout ? dockMove(layout, from, want, free) : from;

  return {
    mount(context) {
      ctx = context;
      blocks.length = 0;
      const base = layoutPark(PLAN, HOUSES, FLOWER_SEED);
      const inLr = (p: Point, extra: number) =>
        Math.abs(p.x - LR.x) < LR_CLEAR.w / 2 + extra &&
        Math.abs(p.z - LR.z) < LR_CLEAR.d / 2 + extra;
      layout = {
        ...base,
        trees: base.trees.filter((t) => !inLr(t, t.r + 0.6)),
        bushes: base.bushes.filter((b) => !inLr(b, 1)),
        flowers: base.flowers.filter((f) => !inLr(f, 0)),
      };
      world = new Group();
      const park = buildPark(layout);
      // Day lights out, night lights in (outside the flipped group).
      for (const o of [...park.children])
        if (o instanceof AmbientLight || o instanceof DirectionalLight)
          park.remove(o);
      mirror = new Group();
      mirror.scale.x = -1;
      mirror.add(park);
      world.add(mirror);

      // Night colours: dark ground fade, dimmed flowers.
      park.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const m = o.material;
        if (
          m instanceof MeshBasicMaterial &&
          m.map &&
          o.geometry instanceof CircleGeometry
        ) {
          o.material = new MeshBasicMaterial({
            map: nightGround(layout?.plan.radius ?? 20),
          });
        } else if (m instanceof MeshBasicMaterial && !m.map && !m.transparent) {
          m.color.lerp(new Color(0x16204a), 0.5);
        }
      });
      world.add(new AmbientLight(0x4a5aa5, 1.15));
      const moon = sun();
      moon.color.set(0xa9bbff);
      moon.intensity = 0.85;
      world.add(moon);

      // Warm windows and a glow in front of every house.
      const halo = radialTexture(
        'rgba(255,214,150,0.55)',
        'rgba(255,214,150,0)',
      );
      const glow = (p: Point, r: number, y = 0.065) => {
        const m = new Mesh(
          new PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2),
          new MeshBasicMaterial({
            map: halo,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
          }),
        );
        m.position.set(p.x, y, p.z);
        park.add(m);
      };
      for (const h of layout.houses) {
        park.add(windows(h));
        const out = { x: -Math.sin(h.rotationY), z: -Math.cos(h.rotationY) };
        glow({ x: h.door.x + out.x * 1.3, z: h.door.z + out.z * 1.3 }, 2);
      }

      // Lanterns along the main path.
      const lantern = (p: Point) => {
        const g = new Group();
        g.position.set(p.x, 0, p.z);
        const post = new Mesh(
          new CylinderGeometry(0.05, 0.07, 1.7, 8),
          new MeshLambertMaterial({ color: PARK.benchLeg }),
        );
        post.position.y = 0.85;
        const lamp = new Mesh(
          new SphereGeometry(0.2, 12, 8),
          new MeshBasicMaterial({ color: WARM }),
        );
        lamp.position.y = 1.85;
        g.add(post, lamp);
        park.add(g);
        glow(p, 2.6);
      };
      const lay = layout;
      let travelled = 0;
      let next = 3;
      let side = 1;
      lay.mainPath.forEach((p, i) => {
        const q = lay.mainPath[i - 1];
        if (q) travelled += Math.hypot(p.x - q.x, p.z - q.z);
        if (travelled < next) return;
        const a = lay.mainPath[Math.min(i + 1, lay.mainPath.length - 1)] ?? p;
        const d = Math.hypot(a.x - p.x, a.z - p.z) || 1;
        const spot = {
          x: p.x - ((a.z - p.z) / d) * 1.5 * side,
          z: p.z + ((a.x - p.x) / d) * 1.5 * side,
        };
        if (canStand(lay, spot, 0.5) && !inLr(spot, 1)) {
          lantern(spot);
          next = travelled + 4.5;
          side = -side;
        }
      });

      // The jetty (same place as in the Entrance), a bench and the open-air living room.
      park.add(buildDock());
      for (const b of lay.plan.benches) park.add(parkBench(b.at, b.rotationY));
      const lr = new Group();
      lr.position.set(LR.x, 0, LR.z);
      park.add(lr);
      const kit: Kit = {
        root: lr,
        box(size, p, color, opts = {}) {
          const m = new Mesh(
            new BoxGeometry(...size),
            opts.emissive
              ? new MeshBasicMaterial({ color })
              : new MeshLambertMaterial({ color }),
          );
          m.position.set(p[0], p[1] + size[1] / 2, p[2]);
          if (opts.rotY) m.rotation.y = opts.rotY;
          lr.add(m);
          if (opts.solid) kit.block(p[0], p[2], size[0], size[2]);
          return m;
        },
        cyl(r, h, p, color, opts = {}) {
          const m = new Mesh(
            new CylinderGeometry(opts.rTop ?? r, r, h, 20),
            opts.emissive
              ? new MeshBasicMaterial({ color })
              : new MeshLambertMaterial({ color }),
          );
          m.position.set(p[0], p[1] + h / 2, p[2]);
          lr.add(m);
          if (opts.solid) kit.block(p[0], p[2], r * 2, r * 2);
          return m;
        },
        ball(r, p, color, opts = {}) {
          const m = new Mesh(
            new SphereGeometry(r, 16, 12),
            opts.emissive
              ? new MeshBasicMaterial({ color })
              : new MeshLambertMaterial({ color }),
          );
          m.scale.y = opts.squash ?? 1;
          m.position.set(p[0], p[1] + r * (opts.squash ?? 1), p[2]);
          lr.add(m);
          if (opts.solid) kit.block(p[0], p[2], r * 2, r * 2);
          return m;
        },
        flat(w, d, x, z, color, y) {
          const m = new Mesh(
            new PlaneGeometry(w, d).rotateX(-Math.PI / 2),
            new MeshLambertMaterial({ color }),
          );
          m.position.set(x, y, z);
          m.userData['flat'] = true;
          lr.add(m);
          return m;
        },
        block(x, z, w, d) {
          blocks.push({ x: x + LR.x, z: z + LR.z, hw: w / 2, hd: d / 2 });
        },
      };
      kit.flat(5.2, 3.4, 0, 0, C.coral, 0.07);
      kit.flat(4.6, 2.8, 0, 0, C.coralPale, 0.075);
      sofa(kit, 0, -1.1, 2.8, C.petrol, 'south');
      kit.box([1.3, 0.32, 0.8], [0, 0.07, 0.35], C.wood, { solid: true });
      snacks(kit, 0, 0.4, 0.35);
      // The park is flipped: turn the shelf so its books face the camera side.
      const before = lr.children.length;
      shelf(kit, -3.1, -0.4, 2, 1.8, 'z');
      const turned = new Group();
      turned.position.set(-3.1, 0, -0.4);
      for (const m of lr.children.splice(before)) {
        m.position.x += 3.1;
        m.position.z += 0.4;
        turned.add(m);
      }
      turned.rotation.y = Math.PI;
      lr.add(turned);
      floorLamp(kit, 2.6, -1.3, C.coralLight);
      plant(kit, 2.8, 0.9, 1.1);
      kit.ball(0.5, [-1.7, 0.07, 1.2], C.cat, { squash: 0.7, solid: true });
      const lampLight = new PointLight(WARM, 14, 9, 1.6);
      lampLight.position.set(2.6, 1.8, -1.3);
      lr.add(lampLight);
      // Park plants around the room: trees, bushes and flowers (same shapes as the park).
      let treeIndex = 2000;
      for (const [x, z, round] of [
        [-4.8, -2.4, true],
        [4.9, -1.6, false],
        [-4.6, 2.3, false],
      ] as const) {
        const p = { x: LR.x + x, z: LR.z + z };
        park.add(parkTree(p, round, treeIndex++));
        blocks.push({ x: p.x, z: p.z, hw: 0.6, hd: 0.6 });
      }
      park.add(
        bushes(
          [
            [-4.2, -0.4],
            [4.3, 1.4],
            [5.2, 3.0],
            [-3.2, 2.9],
          ].map(([x, z]) => ({ x: LR.x + (x ?? 0), z: LR.z + (z ?? 0) })),
        ),
      );
      const rng = createRng(11);
      const placed: Flower[] = [];
      for (let n = 0; n < 200 && placed.length < 36; n++) {
        const x = LR.x + (rng() - 0.5) * 9;
        const z = LR.z + (rng() - 0.5) * 6;
        const onRug = Math.abs(x - LR.x) < 2.8 && Math.abs(z - LR.z) < 1.9;
        const gap = FLOWER_RADIUS * 2.2;
        if (
          onRug ||
          Math.hypot(x - LR.x, z - LR.z) < 2.6 ||
          placed.some((f) => Math.hypot(f.x - x, f.z - z) < gap) ||
          base.flowers.some((f) => Math.hypot(f.x - x, f.z - z) < gap)
        )
          continue;
        placed.push({ x, z, species: Math.floor(rng() * 4), scale: 0.9 });
      }
      for (const m of flowerMeshes(placed)) {
        m.position.y += 0.001;
        park.add(m);
      }
      applyShadowFlags(world);
      setSunShadows(world, shadowsOn);

      // Glowing signs (text must not be mirrored: they live outside the flipped group).
      const signAt = (p: Point, o: Parameters<typeof makeSign>[0]) => {
        const s = makeSign({ ...o, night: true });
        s.position.set(mx(p.x), 0, p.z);
        world?.add(s);
        blocks.push({ x: p.x, z: p.z, hw: 0.4, hd: 0.4 });
        return s;
      };
      for (const h of lay.houses) {
        const out = { x: -Math.sin(h.rotationY), z: -Math.cos(h.rotationY) };
        const side = { x: Math.cos(h.rotationY), z: -Math.sin(h.rotationY) };
        const pick = [2.1, -2.1]
          .map((k) => ({
            x: h.door.x + out.x * 1.2 + side.x * k,
            z: h.door.z + out.z * 1.2 + side.z * k,
          }))
          .find((p) => canStand(lay, p, 0.5)) ?? {
          x: h.door.x + out.x * 2.4,
          z: h.door.z + out.z * 2.4,
        };
        signAt(pick, {
          lines: [`House ${h.index + 1}`, EXPLAIN[h.index] ?? ''],
          w: 2.7,
          h: 1.6,
          height: 1.5,
        });
      }
      signAt(
        { x: DOCK.shoreX + 0.9, z: DOCK.z + 1.9 },
        {
          lines: [
            'Welcome',
            'This is the other side. Here the garden explains itself.',
          ],
          w: 2.9,
          h: 1.6,
          height: 1.5,
        },
      );
      signAt(
        { x: LR.x + 3.4, z: LR.z + 2.7 },
        {
          lines: [
            'Living room',
            'Under open sky. Not a house, just a place to rest.',
          ],
          w: 2.7,
          h: 1.6,
          height: 1.3,
        },
      );
      const jump = makeSign({
        lines: ['Jump'],
        w: 1.1,
        h: 0.45,
        height: 1.4,
        night: true,
        pick: 'jump',
      });
      jump.position.set(mx(JUMP_SIGN_AT.x), 0, JUMP_SIGN_AT.z);
      world.add(jump);

      // Fireflies.
      const count = 70;
      flyBase = new Float32Array(count * 3);
      const fr = createRng(5);
      for (let i = 0; i < count; i++) {
        const a = fr() * Math.PI * 2;
        const r = Math.sqrt(fr()) * (lay.plan.radius - 2);
        flyBase[i * 3] = Math.cos(a) * r;
        flyBase[i * 3 + 1] = 0.5 + fr() * 1.8;
        flyBase[i * 3 + 2] = Math.sin(a) * r;
      }
      const fg = new BufferGeometry();
      fg.setAttribute('position', new BufferAttribute(flyBase.slice(), 3));
      flies = new Points(
        fg,
        new PointsMaterial({
          color: 0xfff0a0,
          size: 7,
          sizeAttenuation: false,
          map: radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      );
      world.add(flies);

      context.scene.background = new Color(NIGHT_SKY);
      play = createDockPlay({
        parent: mirror,
        destination: 'entrance',
        veil: '#0e1738',
        ringColor: 0xdcecf8,
      });
      pos = play.arrived ? WATER_POINT : lay.start;
      heading = lay.gate.rotationY;
      route = null;
      ghost = createGhost();
      const glowLight = new PointLight(WARM, 5, 6, 1.5);
      glowLight.position.y = 1;
      ghost.add(glowLight);
      shadow = createShadow();
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xff9f8f }),
      );
      marker.position.y = 0.06;
      marker.visible = false;
      context.scene.add(world, ghost, shadow, marker);
      ghost.position.set(mx(pos.x), 0, pos.z);
      context.setCameraBounds(lay.plan.radius + 1.4);
      context.setCameraFocus({ x: mx(pos.x), z: pos.z }, true);
    },

    setShadows(on) {
      shadowsOn = on;
      if (world) setSunShadows(world, on);
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost || !shadow || !marker || !layout) return;
      time += dt;
      const show = (y: number, shade: number, lift: number) => {
        ghost?.position.set(mx(pos.x), y, pos.z);
        if (ghost) ghost.rotation.y = -heading;
        shadow?.position.set(mx(pos.x), SHADOW_Y + lift, pos.z);
        shadow?.scale.setScalar(Math.max(shade, 0.001));
        ctx?.setCameraFocus({ x: mx(pos.x), z: pos.z });
      };
      // Fireflies drift.
      if (flies) {
        const a = flies.geometry.getAttribute('position');
        for (let i = 0; i < a.count; i++) {
          const k = i * 3;
          a.setXYZ(
            i,
            (flyBase[k] ?? 0) + Math.sin(time * 0.5 + i) * 0.8,
            (flyBase[k + 1] ?? 0) + Math.sin(time * 0.9 + i * 2) * 0.35,
            (flyBase[k + 2] ?? 0) + Math.cos(time * 0.4 + i * 1.3) * 0.8,
          );
        }
        a.needsUpdate = true;
      }

      const pose = play?.update(dt, pos) ?? null;
      if (pose) {
        pos = { x: pose.x, z: pose.z };
        heading = pose.heading;
        ctx.clearTarget();
        route = null;
        marker.visible = false;
        show(pose.y, pose.shadow, 0.1);
        return;
      }

      // Display directions are flipped on x: park x = -display x.
      const d = moveToWorld(actions.move);
      const dir = { x: -d.x, z: d.z };
      const tap = actions.target
        ? { x: mx(actions.target.x), z: actions.target.z }
        : null;
      let want: Point | null = null;
      const step = SPEED * dt;
      if (dir.x !== 0 || dir.z !== 0 || actions.cancel) {
        route = null;
      } else if (actions.pick === 'jump' && play) {
        ctx.clearTarget();
        route = onDock(pos) ? [DOCK_END] : [DOCK_ENTRY, DOCK_END];
        progress = { index: 0 };
      } else if (tap) {
        route = null;
      }
      let goal: Point | null = null;
      if (dir.x !== 0 || dir.z !== 0) {
        if (actions.target) ctx.clearTarget();
        want = { x: pos.x + dir.x * step, z: pos.z + dir.z * step };
      } else if (route) {
        const f = followRoute(route, progress, pos, step);
        progress = f.progress;
        want = f.want;
        goal = route[route.length - 1] ?? null;
        if (!want) route = null;
      } else if (tap) {
        const dx = tap.x - pos.x;
        const dz = tap.z - pos.z;
        const dist = Math.hypot(dx, dz);
        goal = tap;
        if (dist <= Math.max(step, 0.05)) {
          want = tap;
          ctx.clearTarget();
        } else
          want = {
            x: pos.x + (dx / dist) * step,
            z: pos.z + (dz / dist) * step,
          };
      }
      if (want) {
        const next = walk(pos, want);
        const moved = Math.hypot(next.x - pos.x, next.z - pos.z);
        if (moved > 1e-4) {
          const g = Math.atan2(next.x - pos.x, next.z - pos.z);
          const diff = Math.atan2(Math.sin(g - heading), Math.cos(g - heading));
          heading += diff * Math.min(1, 14 * dt);
        }
        if ((tap || route) && moved < step * 0.1) {
          ctx.clearTarget();
          route = null;
          goal = null;
        }
        pos = next;
      }
      marker.visible = goal !== null;
      if (goal) marker.position.set(mx(goal.x), 0.06, goal.z);
      dockLift +=
        ((onDock(pos) ? DOCK.deck : 0) - dockLift) * Math.min(1, 12 * dt);
      show(0.2 + dockLift + 0.04 * Math.sin(time * 4), 1, dockLift);
    },

    teleport(point) {
      pos = { ...point };
      route = null;
    },

    unmount() {
      play?.dispose();
      play = null;
      if (ctx) ctx.scene.background = null;
      for (const o of [world, ghost, shadow, marker] as (Object3D | null)[]) {
        if (!o) continue;
        o.removeFromParent();
        disposeTree(o);
      }
      world = mirror = ghost = shadow = marker = flies = null;
      ctx = null;
      layout = null;
      blocks.length = 0;
    },

    debugState() {
      return { ghost: { x: pos.x, z: pos.z }, dock: { onDock: onDock(pos) } };
    },
  };
}

export const mirrorGarden: RoomModule = {
  id: 'mirror-garden',
  titleKey: 'room.mirror-garden.title',
  create: createMirrorGarden,
};
