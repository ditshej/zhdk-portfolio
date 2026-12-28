import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { ActionState, Point } from '../../core/actions';
import {
  canStand,
  doorNear,
  groundHeight,
  groundHeightAround,
  WALKER_RADIUS,
  layoutPark,
  moveWalker,
  routeFromTo,
  routeToHouse,
} from '../../core/garden';
import { houseCorners } from '../../core/camera';
import { followRoute, type RouteProgress } from '../../core/follow';
import { moveToWorld } from '../../core/iso';
import { seatPoint, STANDING, stepSit, type SitState } from '../../core/sit';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import { FLOWER_SEED, HOUSES, PARK } from './config';
import { PARK as COLORS } from './palette';
import { createAmbient, prefersReducedMotion, type Ambient } from './ambient';
import { createGhost } from './ghost';
import {
  hidingHouses,
  hidingSignposts,
  hidingTrees,
} from '../../core/occlusion';
import {
  BENCH_SEAT_HEIGHT,
  applyShadowFlags,
  buildPark,
  createShadow,
  disposeTree,
  setHouseOpacity,
  setSunShadows,
  setSignpostOpacity,
  setTreeOpacity,
  SHADOW_Y,
} from './scene';
import { buildSignposts, type Signposts } from './signpost';
import {
  buildDock,
  DOCK,
  DOCK_END,
  DOCK_ENTRY,
  dockMove,
  JUMP_SIGN_AT,
  onDock,
  WATER_POINT,
} from '../_mirror/dock';
import { createDockPlay, type DockPlay } from '../_mirror/play';
import { makeSign } from '../_mirror/sign';

/** DIT-1068 prototype: the jetty with the "Jump" sign exists only in dev and the e2e build. */
const DOCK_ON = import.meta.env.DEV || import.meta.env.MODE === 'e2e';

const SPEED = 4; // world units per second
const REACHED = 0.05;
const FADE_OPACITY = 0.3; // a house or tree that hides the ghost
const HOVER = 0.2; // the ghost floats above its shadow
const BOB = 0.04;
const SHADOW_RADIUS = 0.55;
/** The camera keeps a house in view when the ghost is this close to its door. */
const KEEP_REACH = 4;
const PARK_EDGE_MARGIN = 1.4; // bush ring (0.3) plus the bush radius, plus a little
const FADE_SPEED = 5; // opacity change per second
const SIT_SPEED = 3; // blend per second between standing and sitting
const SIT_SQUASH = 0.88; // the seated ghost is a little lower
const TURN = 14; // how fast the ghost turns to its walking direction

function createEntrance(): Room {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  let ctx: RoomContext | null = null;
  let garden: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let shadow: Mesh | null = null;
  let pos: Point = layout.start;
  let heading = layout.gate.rotationY;
  let target: Point | null = null;
  let keptHouse: number | null = null;
  let nearHouse: number | null = null;
  let signposts: Signposts | null = null;
  let stopLocale: (() => void) | null = null;
  // Walking along the paths to a tapped house.
  let route: Point[] | null = null;
  let routeHouse: number | null = null;
  let progress: RouteProgress = { index: 0 };
  let time = 0;
  let ambient: Ambient | null = null;
  let motionQuery: MediaQueryList | null = null;
  let sit: SitState = STANDING;
  let sitBlend = 0; // 0 = standing, 1 = seated
  let lastBench: (typeof PARK.benches)[number] | null = null;
  const onMotionChange = () => ambient?.setEnabled(!prefersReducedMotion());
  let ghostY = 0;
  let play: DockPlay | null = null;
  let dockLift = 0;
  let shadowsOn = false;
  const opacity = layout.houses.map(() => 1);
  const treeOpacity = layout.trees.map(() => 1);
  const postOpacity = layout.signposts.map(() => 1);
  const postCenters = layout.signposts.map((p) => p.at);

  return {
    mount(context) {
      ctx = context;
      pos = layout.start;
      opacity.fill(1);
      treeOpacity.fill(1);
      postOpacity.fill(1);
      route = null;
      routeHouse = null;
      sit = STANDING;
      sitBlend = 0;
      lastBench = null;
      heading = layout.gate.rotationY;
      garden = buildPark(layout);
      ambient = createAmbient(layout, garden);
      garden.add(ambient.group);
      ambient.setEnabled(!prefersReducedMotion());
      motionQuery =
        window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
      motionQuery?.addEventListener('change', onMotionChange);
      const title = (house: number) =>
        context.text(HOUSES[house]?.titleKey ?? 'room.entrance.title');
      signposts = buildSignposts(layout.signposts, title);
      garden.add(signposts.group);
      if (DOCK_ON) {
        garden.add(buildDock());
        const sign = makeSign({
          lines: ['Jump'],
          w: 1.1,
          h: 0.45,
          height: 1.4,
          pick: 'jump',
        });
        sign.position.set(JUMP_SIGN_AT.x, 0, JUMP_SIGN_AT.z);
        garden.add(sign);
        play = createDockPlay({
          parent: garden,
          destination: 'mirror-garden',
          veil: '#0e1738',
          ringColor: COLORS.pondRing,
        });
        dockLift = 0;
        if (play.arrived) pos = WATER_POINT;
      }
      applyShadowFlags(garden);
      setSunShadows(garden, shadowsOn);
      stopLocale = context.onLocale(() => signposts?.setLabels(title));
      ghost = createGhost();
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xff9f8f }),
      );
      marker.position.y = 0.06;
      marker.visible = false;
      shadow = createShadow();
      context.scene.add(garden, ghost, shadow, marker);
      ghost.position.set(pos.x, 0, pos.z);
      ghost.rotation.y = heading;
      context.setCameraBounds(layout.plan.radius + PARK_EDGE_MARGIN);
      ghost.position.set(pos.x, 0, pos.z);
      context.setCameraFocus(pos, true);
    },

    setShadows(on) {
      shadowsOn = on;
      if (garden) setSunShadows(garden, on);
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost || !marker || !shadow) return;
      time += dt;
      const step = SPEED * dt;
      const dir = moveToWorld(actions.move);
      let want: Point | null = null;
      target = actions.target;
      const tapped = /^house:(\d+)$/.exec(actions.pick ?? '');
      const pose = play?.update(dt, pos) ?? null;
      if (pose) {
        // The jump or the arrival runs: the ghost follows it, input waits.
        pos = { x: pose.x, z: pose.z };
        heading = pose.heading;
        ctx.clearTarget();
        target = null;
        route = null;
        routeHouse = null;
        ghost.position.set(pos.x, pose.y, pos.z);
        ghost.rotation.y = heading;
        ghost.scale.y = 1;
        shadow.position.set(pos.x, SHADOW_Y + 0.1, pos.z);
        shadow.scale.setScalar(Math.max(pose.shadow, 0.001));
        marker.visible = false;
        ambient?.update(time);
        ctx.setCameraFocus(pos);
        return;
      }
      shadow.scale.setScalar(1);
      if (dir.x !== 0 || dir.z !== 0 || actions.cancel) {
        // Keyboard input cancels a route.
        route = null;
        routeHouse = null;
      } else if (actions.pick === 'jump' && play) {
        // A tap on the "Jump" sign: walk to the end of the jetty.
        ctx.clearTarget();
        target = null;
        route = onDock(pos) ? [DOCK_END] : [DOCK_ENTRY, DOCK_END];
        routeHouse = null;
        progress = { index: 0 };
      } else if (tapped) {
        // A tap on a house or its sign: follow the paths to its door.
        const index = Number(tapped[1]);
        const found = routeFromTo(layout, pos, index);
        ctx.clearTarget();
        target = null;
        route = found.length > 0 ? found : null;
        routeHouse = route ? index : null;
        progress = { index: 0 };
      } else if (actions.target) {
        // A tap on the ground replaces the route.
        route = null;
        routeHouse = null;
      }
      if (dir.x !== 0 || dir.z !== 0) {
        // Keyboard movement wins over a pending target.
        ctx.clearTarget();
        target = null;
        want = { x: pos.x + dir.x * step, z: pos.z + dir.z * step };
      } else if (route) {
        const next = followRoute(route, progress, pos, step);
        progress = next.progress;
        want = next.want;
        if (!want) {
          route = null;
          routeHouse = null;
        }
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
        const next = DOCK_ON
          ? dockMove(layout, pos, want)
          : moveWalker(layout, pos, want);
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
        if ((target || route) && moved < step * 0.1) {
          ctx.clearTarget();
          target = null;
          route = null;
          routeHouse = null;
        }
        pos = next;
      }

      // Standing still at a bench sits down; the next input stands up again.
      const input =
        want !== null ||
        route !== null ||
        actions.target !== null ||
        actions.pick !== null ||
        actions.interact ||
        actions.cancel;
      sit = stepSit(sit, input, pos, PARK.benches, dt);
      const sitGoal = sit.seated ? 1 : 0;
      sitBlend +=
        Math.sign(sitGoal - sitBlend) *
        Math.min(Math.abs(sitGoal - sitBlend), SIT_SPEED * dt);
      const bench = sit.bench !== null ? PARK.benches[sit.bench] : undefined;
      if (bench && sit.seated) lastBench = bench;

      // On a hill the ghost and its shadow follow the dome surface.
      dockLift +=
        ((onDock(pos) ? DOCK.deck : 0) - dockLift) * Math.min(1, 12 * dt);
      ghostY =
        groundHeightAround(layout, pos, WALKER_RADIUS) +
        dockLift +
        HOVER +
        BOB * Math.sin(time * 4);
      let shownX = pos.x;
      let shownZ = pos.z;
      let shownHeading = heading;
      if (lastBench && sitBlend > 0) {
        const seat = seatPoint(lastBench);
        const k = sitBlend * sitBlend * (3 - 2 * sitBlend);
        shownX += (seat.x - pos.x) * k;
        shownZ += (seat.z - pos.z) * k;
        ghostY += (BENCH_SEAT_HEIGHT - ghostY) * k;
        shownHeading +=
          Math.atan2(
            Math.sin(lastBench.rotationY - heading),
            Math.cos(lastBench.rotationY - heading),
          ) * k;
        ghost.scale.y = 1 - (1 - SIT_SQUASH) * k;
      } else {
        ghost.scale.y = 1;
      }
      ghost.position.set(shownX, ghostY, shownZ);
      shadow.position.set(
        shownX,
        SHADOW_Y + groundHeightAround(layout, pos, SHADOW_RADIUS) + dockLift,
        shownZ,
      );
      ghost.rotation.y = shownHeading;
      const goal = route ? (route[route.length - 1] ?? null) : target;
      marker.visible = goal !== null;
      if (goal) marker.position.set(goal.x, 0.06, goal.z);

      // Door hint: shown only while the ghost stands at a door. The door stays closed.
      const house = doorNear(layout, pos);
      const index = house?.index ?? null;
      if (index !== nearHouse) {
        nearHouse = index;
        const titleKey = house ? HOUSES[house.index]?.titleKey : undefined;
        ctx.setNotice(titleKey ? [titleKey, 'entrance.doorClosed'] : null);
      }
      // A house close to the ghost stays fully in view, even past the park edge.
      const close = doorNear(layout, pos, KEEP_REACH);
      if ((close?.index ?? null) !== keptHouse) {
        keptHouse = close?.index ?? null;
        ctx.setCameraKeep(close ? houseCorners(close) : null);
      }
      // Houses and trees between the camera and the ghost fade out, then fade back in.
      const fade = (
        levels: number[],
        hiding: readonly number[],
        apply: (root: Group, i: number, o: number) => void,
      ) =>
        levels.forEach((o, i) => {
          const goal = hiding.includes(i) ? FADE_OPACITY : 1;
          const next =
            o +
            Math.sign(goal - o) * Math.min(Math.abs(goal - o), FADE_SPEED * dt);
          if (next === o || !garden) return;
          levels[i] = next;
          apply(garden, i, next);
        });
      fade(opacity, hidingHouses(layout.houses, pos), setHouseOpacity);
      fade(treeOpacity, hidingTrees(layout.trees, pos), setTreeOpacity);
      fade(postOpacity, hidingSignposts(postCenters, pos), setSignpostOpacity);
      ambient?.update(time);
      ctx.setCameraFocus(pos);
    },

    // Test hook; dead code in production builds (checked by hooks-build.test.ts).
    ...(import.meta.env.DEV || import.meta.env.MODE === 'e2e'
      ? {
          teleport(point) {
            if (!canStand(layout, point) && !onDock(point))
              throw new Error('teleport: cannot stand there');
            pos = point;
            target = null;
            ctx?.setCameraFocus(pos, true);
          },
        }
      : {}),

    unmount() {
      for (const o of [garden, ghost, shadow, marker]) {
        if (!o) continue;
        o.removeFromParent();
        disposeTree(o);
      }
      play?.dispose();
      play = null;
      ctx?.setNotice(null);
      motionQuery?.removeEventListener('change', onMotionChange);
      motionQuery = null;
      ambient = null;
      stopLocale?.();
      stopLocale = null;
      signposts = null;
      route = null;
      routeHouse = null;
      garden = ghost = shadow = marker = null;
      ctx = null;
      target = null;
      nearHouse = null;
      keptHouse = null;
    },

    debugState() {
      return {
        ghost: { x: pos.x, z: pos.z },
        ghostY,
        groundY: groundHeight(layout, pos),
        hills: layout.plan.hills,
        target,
        nearHouse,
        houseOpacity: [...opacity],
        treeOpacity: [...treeOpacity],
        postOpacity: [...postOpacity],
        routeHouse,
        ambient: ambient?.enabled ?? false,
        sunShadow: shadowsOn,
        seated: sit.seated,
        benches: PARK.benches.map((b) => ({ x: b.at.x, z: b.at.z })),
        signLabels: signposts?.labels() ?? [],
        signposts: layout.signposts.map((p) => ({
          at: p.at,
          arms: p.arms.map((a) => ({ house: a.house, angle: a.angle })),
        })),
        trees: layout.trees.map((t) => ({ x: t.x, z: t.z })),
        /** Standing spots behind a tree, seen from the camera (for tests). */
        treeHideSpots: layout.trees.flatMap((t) => {
          const p = { x: t.x - 1.3, z: t.z - 1.3 };
          return canStand(layout, p) && hidingTrees(layout.trees, p).length > 0
            ? [p]
            : [];
        }),
        shadow: shadow
          ? { x: shadow.position.x, y: shadow.position.y, z: shadow.position.z }
          : null,
        houses: layout.houses.map((h) => ({
          title: h.titleKey,
          x: h.x,
          z: h.z,
          door: h.door,
          approach: h.approach,
        })),
        entrance: { gate: layout.gate.at, start: layout.start },
        routes: layout.houses.map((h) => routeToHouse(layout, h.index)),
      };
    },
  };
}

export const entrance: RoomModule = {
  id: 'entrance',
  titleKey: 'room.entrance.title',
  create: createEntrance,
};
