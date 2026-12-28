import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { ActionState, Point } from '../../core/actions';
import { houseCorners } from '../../core/camera';
import { followRoute, type RouteProgress } from '../../core/follow';
import {
  canStand,
  doorNear,
  groundHeight,
  groundHeightAround,
  layoutPark,
  walkPath,
  WALKER_RADIUS,
} from '../../core/garden';
import { moveToWorld } from '../../core/iso';
import {
  JETTY,
  jettyEnd,
  jettyLanding,
  moveWithJetty,
  onJetty,
} from '../../core/jetty';
import { mirrorLayout } from '../../core/mirror';
import { hidingHouses, hidingTrees } from '../../core/occlusion';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import {
  createAmbient,
  prefersReducedMotion,
  type Ambient,
} from '../entrance/ambient';
import { FLOWER_SEED, HOUSES, PARK } from '../entrance/config';
import { createGhost } from '../entrance/ghost';
import { NIGHT, NIGHT_TOKENS } from '../entrance/palette';
import {
  applyShadowFlags,
  buildPark,
  createShadow,
  disposeTree,
  setHouseOpacity,
  setSunShadows,
  setTreeOpacity,
  SHADOW_Y,
} from '../entrance/scene';
import {
  addWindows,
  buildJetty,
  buildLanterns,
  createFireflies,
  type Fireflies,
} from './night';

const SPEED = 4; // world units per second, as in the entrance garden
const FADE_OPACITY = 0.3; // a house or tree that hides the ghost
const FADE_SPEED = 5; // opacity change per second
const HOVER = 0.2; // the ghost floats above its shadow
const BOB = 0.04;
const SHADOW_RADIUS = 0.55;
const TURN = 14; // how fast the ghost turns to its walking direction
const KEEP_REACH = 4; // the camera keeps a house in view when the ghost is this close to its door
const PARK_EDGE_MARGIN = 1.4;
const MIRRORED = true;

/** The mirror garden: the park of the entrance garden, mirrored left/right, at night. */
function createMirrorGarden(): Room {
  // Same park (seed, houses, plan) as the entrance garden, mirrored. No door opens here.
  const layout = mirrorLayout(layoutPark(PARK, HOUSES, FLOWER_SEED));
  const start = jettyEnd(MIRRORED);
  const landing = jettyLanding(MIRRORED);
  let ctx: RoomContext | null = null;
  let garden: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let shadow: Mesh | null = null;
  let ambient: Ambient | null = null;
  let fireflies: Fireflies | null = null;
  let motionQuery: MediaQueryList | null = null;
  let pos: Point = start;
  let heading = Math.atan2(landing.x - start.x, landing.z - start.z);
  let target: Point | null = null;
  let route: Point[] | null = null;
  let progress: RouteProgress = { index: 0 };
  let keptHouse: number | null = null;
  let time = 0;
  let ghostY = 0;
  let shadowsOn = false;
  const opacity = layout.houses.map(() => 1);
  const treeOpacity = layout.trees.map(() => 1);
  const motion = () => !prefersReducedMotion();
  const onMotionChange = () => ambient?.setEnabled(motion());

  const groundAt = (p: Point, radius: number) =>
    Math.max(
      groundHeightAround(layout, p, radius),
      onJetty(p, MIRRORED) ? JETTY.deck : 0,
    );

  return {
    mount(context) {
      ctx = context;
      pos = start;
      heading = Math.atan2(landing.x - start.x, landing.z - start.z);
      target = null;
      route = null;
      keptHouse = null;
      opacity.fill(1);
      treeOpacity.fill(1);
      garden = buildPark(layout, NIGHT, MIRRORED);
      addWindows(garden, layout);
      garden.add(buildJetty(), buildLanterns(layout));
      ambient = createAmbient(layout, garden, {
        butterflies: false,
        ringColor: NIGHT_TOKENS.pondRing,
      });
      garden.add(ambient.group);
      ambient.setEnabled(motion());
      fireflies = createFireflies(layout);
      garden.add(fireflies.group);
      motionQuery =
        window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
      motionQuery?.addEventListener('change', onMotionChange);
      applyShadowFlags(garden);
      setSunShadows(garden, shadowsOn);
      ghost = createGhost();
      marker = new Mesh(
        new RingGeometry(0.25, 0.4, 24).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xff9f8f }),
      );
      marker.position.y = 0.06;
      marker.visible = false;
      shadow = createShadow();
      context.scene.add(garden, ghost, shadow, marker);
      ghost.position.set(pos.x, JETTY.deck + HOVER, pos.z);
      ghost.rotation.y = heading;
      context.setBackground(NIGHT_TOKENS.sky);
      context.setCameraBounds(layout.plan.radius + PARK_EDGE_MARGIN);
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
      if (dir.x !== 0 || dir.z !== 0 || actions.cancel) {
        route = null;
      } else if (actions.target) {
        // A tap on the ground: over the jetty to land first, then around the obstacles.
        const from = onJetty(pos, MIRRORED) ? landing : pos;
        const found = walkPath(layout, from, actions.target);
        ctx.clearTarget();
        target = null;
        const full = from === pos ? found : [landing, ...found];
        route = full.length > 0 ? full : null;
        progress = { index: 0 };
      }
      if (dir.x !== 0 || dir.z !== 0) {
        ctx.clearTarget();
        target = null;
        want = { x: pos.x + dir.x * step, z: pos.z + dir.z * step };
      } else if (route) {
        const next = followRoute(route, progress, pos, step);
        progress = next.progress;
        want = next.want;
        if (!want) route = null;
      }
      if (want) {
        const next = moveWithJetty(layout, pos, want, MIRRORED);
        const moved = Math.hypot(next.x - pos.x, next.z - pos.z);
        if (moved > 1e-4) {
          const goal = Math.atan2(next.x - pos.x, next.z - pos.z);
          const diff = Math.atan2(
            Math.sin(goal - heading),
            Math.cos(goal - heading),
          );
          heading += diff * Math.min(1, TURN * dt);
        }
        // Blocked by a wall or a tree: give up on the route instead of pushing on.
        if (route && moved < step * 0.1) {
          route = null;
        }
        pos = next;
      }

      ghostY = groundAt(pos, WALKER_RADIUS) + HOVER + BOB * Math.sin(time * 4);
      ghost.position.set(pos.x, ghostY, pos.z);
      ghost.rotation.y = heading;
      shadow.position.set(
        pos.x,
        SHADOW_Y + groundAt(pos, SHADOW_RADIUS),
        pos.z,
      );
      const goal = route ? (route[route.length - 1] ?? null) : target;
      marker.visible = goal !== null;
      if (goal) marker.position.set(goal.x, 0.06, goal.z);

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
          const goalOpacity = hiding.includes(i) ? FADE_OPACITY : 1;
          const next =
            o +
            Math.sign(goalOpacity - o) *
              Math.min(Math.abs(goalOpacity - o), FADE_SPEED * dt);
          if (next === o || !garden) return;
          levels[i] = next;
          apply(garden, i, next);
        });
      fade(opacity, hidingHouses(layout.houses, pos), setHouseOpacity);
      fade(treeOpacity, hidingTrees(layout.trees, pos), setTreeOpacity);
      ambient?.update(time);
      fireflies?.update(time, motion());
      ctx.setCameraFocus(pos);
    },

    // Test hook; dead code in production builds (checked by hooks-build.test.ts).
    ...(import.meta.env.DEV || import.meta.env.MODE === 'e2e'
      ? {
          teleport(point) {
            if (!canStand(layout, point) && !onJetty(point, MIRRORED))
              throw new Error('teleport: cannot stand there');
            pos = point;
            target = null;
            route = null;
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
      ctx?.setBackground(null);
      ctx?.setCameraKeep(null);
      motionQuery?.removeEventListener('change', onMotionChange);
      motionQuery = null;
      ambient = null;
      fireflies = null;
      route = null;
      garden = ghost = shadow = marker = null;
      ctx = null;
      target = null;
      keptHouse = null;
    },

    debugState() {
      return {
        night: true,
        mirrored: MIRRORED,
        ghost: { x: pos.x, z: pos.z },
        ghostY,
        groundY: groundHeight(layout, pos),
        onJetty: onJetty(pos, MIRRORED),
        jettyEnd: start,
        houseOpacity: [...opacity],
        treeOpacity: [...treeOpacity],
        houses: layout.houses.map((h) => ({
          title: h.titleKey,
          x: h.x,
          z: h.z,
          door: h.door,
          targetRoom: h.targetRoom ?? null,
        })),
        pond: layout.plan.pond,
        lanterns: garden?.getObjectByName('lanterns')?.children.length ?? 0,
        fireflies: fireflies?.group.children.length ?? 0,
        ambient: ambient?.enabled ?? false,
        sunShadow: shadowsOn,
        /** Standing spots behind a house, seen from the camera (for tests). */
        houseHideSpots: layout.houses.map((h) => {
          const p = { x: h.x - 2.4, z: h.z - 2.4 };
          return canStand(layout, p) &&
            hidingHouses(layout.houses, p).includes(h.index)
            ? p
            : null;
        }),
        shadow: shadow
          ? { x: shadow.position.x, y: shadow.position.y, z: shadow.position.z }
          : null,
      };
    },
  };
}

export const mirrorGarden: RoomModule = {
  id: 'mirror-garden',
  titleKey: 'room.mirror-garden.title',
  create: createMirrorGarden,
  exitTo: { room: 'entrance', labelKey: 'room.mirror-garden.back' },
};
