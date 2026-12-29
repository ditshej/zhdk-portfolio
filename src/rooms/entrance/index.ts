import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { ActionState } from '../../core/actions';
import {
  canStand,
  doorNear,
  groundHeight,
  groundHeightAround,
  WALKER_RADIUS,
  layoutPark,
  routeFromTo,
  routeToHouse,
} from '../../core/garden';
import { JETTY, jettyEnd, jettyLanding, onJetty } from '../../core/jetty';
import { seatPoint, STANDING, stepSit, type SitState } from '../../core/sit';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import { FLOWER_SEED, HOUSES, PARK } from './config';
import { createAmbient, prefersReducedMotion, type Ambient } from './ambient';
import { createGhost } from './ghost';
import { hidingTrees } from '../../core/occlusion';
import { createJumper } from './jump';
import { createView, createWalker } from './walker';
import {
  BENCH_SEAT_HEIGHT,
  applyShadowFlags,
  buildPark,
  createShadow,
  disposeTree,
  setSunShadows,
  SHADOW_Y,
} from './scene';

const HOVER = 0.2; // the ghost floats above its shadow
const BOB = 0.04;
const SHADOW_RADIUS = 0.55;
const PARK_EDGE_MARGIN = 1.4; // bush ring (0.3) plus the bush radius, plus a little
const SIT_SPEED = 3; // blend per second between standing and sitting
const SIT_SQUASH = 0.88; // the seated ghost is a little lower
/** A door with a target room opens when the ghost is this close (less than the 0.9 of the spot in front of it). */
const DOOR_OPEN_REACH = 0.75;
const MIRROR_GARDEN = 'mirror-garden';

/** Objects named `signpost*` in the scene (none since the projects overlay; guards against a return). */
function countSignposts(root: Group | null): number {
  let n = 0;
  root?.traverse((o) => {
    if (o.name.startsWith('signpost')) n++;
  });
  return n;
}

function createEntrance(): Room {
  const layout = layoutPark(PARK, HOUSES, FLOWER_SEED);
  let ctx: RoomContext | null = null;
  let garden: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let shadow: Mesh | null = null;
  const walker = createWalker(layout, false);
  const view = createView(layout);
  const jumper = createJumper(layout, false, MIRROR_GARDEN);
  let nearHouse: number | null = null;
  let time = 0;
  let ambient: Ambient | null = null;
  let motionQuery: MediaQueryList | null = null;
  let sit: SitState = STANDING;
  let sitBlend = 0; // 0 = standing, 1 = seated
  let lastBench: (typeof PARK.benches)[number] | null = null;
  const onMotionChange = () => ambient?.setEnabled(!prefersReducedMotion());
  let ghostY = 0;
  let leaving = false;
  let shadowsOn = false;

  return {
    mount(context) {
      ctx = context;
      view.reset();
      sit = STANDING;
      sitBlend = 0;
      lastBench = null;
      leaving = false;
      walker.reset(layout.start, layout.gate.rotationY);
      // Back from the mirror garden: climbing out of the pond at the end of the jetty.
      const fromMirror = context.arrivedFrom === MIRROR_GARDEN;
      if (fromMirror) walker.reset(jettyEnd(), Math.PI / 2);
      // Coming back from a project room: stand in front of its door, looking away from it.
      const from = layout.houses.find(
        (h) =>
          h.targetRoom !== undefined && h.targetRoom === context.arrivedFrom,
      );
      if (from) {
        walker.pos = from.approach;
        walker.heading = Math.atan2(
          from.approach.x - from.door.x,
          from.approach.z - from.door.z,
        );
      }
      garden = buildPark(layout);
      jumper.mount(context, garden, fromMirror);
      ambient = createAmbient(layout, garden);
      garden.add(ambient.group);
      ambient.setEnabled(!prefersReducedMotion());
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
      ghost.position.set(walker.pos.x, 0, walker.pos.z);
      ghost.rotation.y = walker.heading;
      context.setCameraBounds(layout.plan.radius + PARK_EDGE_MARGIN);
      context.setCameraFocus(walker.pos, true);
    },

    projects() {
      return HOUSES.map((h, i) => ({
        pick: `house:${i}`,
        titleKey: h.titleKey,
      }));
    },

    setShadows(on) {
      shadowsOn = on;
      if (garden) setSunShadows(garden, on);
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost || !marker || !shadow) return;
      time += dt;
      const c = ctx;
      const frame = jumper.update(c, dt, walker, actions);
      if (frame.jumping) {
        // In the air: no walking until the room is left.
        walker.stop();
      }
      const moving = frame.jumping
        ? false
        : walker.advance(c, dt, actions, (pick) => {
            const tapped = /^house:(\d+)$/.exec(pick);
            if (tapped) {
              // A tap on a house or its sign: follow the paths to its door.
              const index = Number(tapped[1]);
              // From the deck the ghost first walks ashore over the landing.
              const landing = onJetty(walker.pos) ? jettyLanding() : null;
              const found = landing
                ? [landing, ...routeFromTo(layout, landing, index)]
                : routeFromTo(layout, walker.pos, index);
              // A door with a room behind it: the last step leads through the door.
              const door = layout.houses[index];
              if (found.length > 0 && door?.targetRoom) found.push(door.door);
              return { route: found, house: index };
            }
            return jumper.pick(pick, walker);
          });
      const pos = walker.pos;

      // Standing still at a bench sits down; the next input stands up again.
      const input =
        moving ||
        walker.route !== null ||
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

      // On a hill the ghost and its shadow follow the dome surface; on the jetty, the deck.
      const floor = (radius: number) =>
        Math.max(
          groundHeightAround(layout, pos, radius),
          onJetty(pos) ? JETTY.deck : 0,
        );
      ghostY =
        floor(WALKER_RADIUS) + HOVER + BOB * Math.sin(time * 4) + frame.lift;
      let shownX = pos.x;
      let shownZ = pos.z;
      let shownHeading = walker.heading;
      if (lastBench && sitBlend > 0) {
        const seat = seatPoint(lastBench);
        const k = sitBlend * sitBlend * (3 - 2 * sitBlend);
        shownX += (seat.x - pos.x) * k;
        shownZ += (seat.z - pos.z) * k;
        ghostY += (BENCH_SEAT_HEIGHT - ghostY) * k;
        shownHeading +=
          Math.atan2(
            Math.sin(lastBench.rotationY - walker.heading),
            Math.cos(lastBench.rotationY - walker.heading),
          ) * k;
        ghost.scale.y = 1 - (1 - SIT_SQUASH) * k;
      } else {
        ghost.scale.y = 1;
      }
      if (frame.pose) {
        shownX = frame.pose.x;
        shownZ = frame.pose.z;
        ghostY = frame.pose.y;
        shownHeading = frame.pose.heading;
      }
      ghost.position.set(shownX, ghostY, shownZ);
      // The ghost's shadow stays on the deck and does not follow it into the water.
      shadow.visible = !frame.jumping && frame.lift === 0;
      shadow.position.set(shownX, SHADOW_Y + floor(SHADOW_RADIUS), shownZ);
      ghost.rotation.y = shownHeading;
      const goal = walker.route
        ? (walker.route[walker.route.length - 1] ?? null)
        : walker.target;
      marker.visible = goal !== null && !frame.jumping;
      if (goal) marker.position.set(goal.x, 0.06, goal.z);

      // Door hint: shown only while the ghost stands at a door. The door stays closed.
      const house = doorNear(layout, pos);
      const index = house?.index ?? null;
      if (index !== nearHouse) {
        nearHouse = index;
        const spec = house ? HOUSES[house.index] : undefined;
        // Only a closed door shows the notice; a door with a room opens instead.
        ctx.setNotice(
          spec && !spec.targetRoom
            ? [spec.titleKey, spec.doorHintKey ?? 'entrance.doorClosed']
            : null,
        );
      }
      const opened = doorNear(layout, pos, DOOR_OPEN_REACH);
      if (opened?.targetRoom && !leaving) {
        leaving = true;
        ctx.clearTarget();
        ctx.goTo(opened.targetRoom);
      }
      view.update(ctx, garden, dt, pos);
      ambient?.update(time);
      ctx.setCameraFocus(pos);
    },

    doorPoint(roomId) {
      const house = layout.houses.find((h) => h.targetRoom === roomId);
      return house ? { x: house.door.x, z: house.door.z } : null;
    },

    // Test hook; dead code in production builds (checked by hooks-build.test.ts).
    ...(import.meta.env.DEV || import.meta.env.MODE === 'e2e'
      ? {
          teleport(point) {
            if (!canStand(layout, point) && !onJetty(point))
              throw new Error('teleport: cannot stand there');
            walker.pos = point;
            walker.stop();
            ctx?.setCameraFocus(point, true);
          },
        }
      : {}),

    unmount() {
      for (const o of [garden, ghost, shadow, marker]) {
        if (!o) continue;
        o.removeFromParent();
        disposeTree(o);
      }
      ctx?.setNotice(null);
      motionQuery?.removeEventListener('change', onMotionChange);
      motionQuery = null;
      ambient = null;
      jumper.unmount();
      walker.stop();
      garden = ghost = shadow = marker = null;
      ctx = null;
      nearHouse = null;
    },

    debugState() {
      const pos = walker.pos;
      const { route, routeHouse, target } = walker;
      return {
        ghost: { x: pos.x, z: pos.z },
        ghostY,
        groundY: groundHeight(layout, pos),
        hills: layout.plan.hills,
        // Where a tap on the ground leads (end of the walked path), or null.
        target: route && routeHouse === null ? (route.at(-1) ?? null) : target,
        nearHouse,
        houseOpacity: [...view.opacity],
        treeOpacity: [...view.treeOpacity],
        routeHouse,
        jump: jumper.state(),
        onJetty: onJetty(pos),
        jettyEnd: jettyEnd(),
        signpostCount: countSignposts(garden),
        ambient: ambient?.enabled ?? false,
        sunShadow: shadowsOn,
        seated: sit.seated,
        benches: PARK.benches.map((b) => ({ x: b.at.x, z: b.at.z })),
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
          targetRoom: h.targetRoom ?? null,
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
