import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { ActionState, Point } from '../../core/actions';
import {
  canStand,
  groundHeight,
  groundHeightAround,
  layoutPark,
  WALKER_RADIUS,
} from '../../core/garden';
import { JETTY, jettyEnd, jettyLanding, onJetty } from '../../core/jetty';
import { mirrorLayout } from '../../core/mirror';
import { hidingHouses } from '../../core/occlusion';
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
  setSunShadows,
  SHADOW_Y,
} from '../entrance/scene';
import { createJumper } from '../entrance/jump';
import { createView, createWalker } from '../entrance/walker';
import {
  addWindows,
  buildLanterns,
  createFireflies,
  type Fireflies,
} from './night';

const HOVER = 0.2; // the ghost floats above its shadow
const BOB = 0.04;
const SHADOW_RADIUS = 0.55;
const PARK_EDGE_MARGIN = 1.4;
const MIRRORED = true;

/** The mirror garden: the park of the entrance garden, mirrored left/right, at night. */
function createMirrorGarden(): Room {
  // Same park (seed, houses, plan) as the entrance garden, mirrored. No door opens here.
  const layout = mirrorLayout(layoutPark(PARK, HOUSES, FLOWER_SEED));
  const start = jettyEnd(MIRRORED);
  const landing = jettyLanding(MIRRORED);
  const facing = Math.atan2(landing.x - start.x, landing.z - start.z);
  const walker = createWalker(layout, MIRRORED);
  const view = createView(layout);
  const jumper = createJumper(layout, MIRRORED, 'entrance');
  let ctx: RoomContext | null = null;
  let garden: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let shadow: Mesh | null = null;
  let ambient: Ambient | null = null;
  let fireflies: Fireflies | null = null;
  let motionQuery: MediaQueryList | null = null;
  let time = 0;
  let ghostY = 0;
  let shadowsOn = false;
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
      walker.reset(start, facing);
      view.reset();
      garden = buildPark(layout, NIGHT, MIRRORED);
      addWindows(garden, layout);
      garden.add(buildLanterns(layout));
      // Coming over the pond from the entrance garden: climbing out at the end of the jetty.
      jumper.mount(context, garden, context.arrivedFrom === 'entrance');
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
      ghost.position.set(start.x, JETTY.deck + HOVER, start.z);
      ghost.rotation.y = facing;
      context.setBackground(NIGHT_TOKENS.sky);
      context.setCameraBounds(layout.plan.radius + PARK_EDGE_MARGIN);
      context.setCameraFocus(start, true);
    },

    setShadows(on) {
      shadowsOn = on;
      if (garden) setSunShadows(garden, on);
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost || !marker || !shadow) return;
      time += dt;
      const frame = jumper.update(ctx, dt, walker, actions);
      if (frame.jumping) walker.stop();
      else
        walker.advance(ctx, dt, actions, (pick) => jumper.pick(pick, walker));
      const pos = walker.pos;

      ghostY =
        groundAt(pos, WALKER_RADIUS) +
        HOVER +
        BOB * Math.sin(time * 4) +
        frame.lift;
      const shownX = frame.pose?.x ?? pos.x;
      const shownZ = frame.pose?.z ?? pos.z;
      if (frame.pose) ghostY = frame.pose.y;
      ghost.position.set(shownX, ghostY, shownZ);
      ghost.rotation.y = frame.pose?.heading ?? walker.heading;
      // The shadow stays on the deck and does not follow the ghost into the water.
      shadow.visible = !frame.jumping && frame.lift === 0;
      shadow.position.set(
        shownX,
        SHADOW_Y + groundAt(pos, SHADOW_RADIUS),
        shownZ,
      );
      const goal = walker.route
        ? (walker.route[walker.route.length - 1] ?? null)
        : walker.target;
      marker.visible = goal !== null && !frame.jumping;
      if (goal) marker.position.set(goal.x, 0.06, goal.z);

      view.update(ctx, garden, dt, pos);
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
      ctx?.setBackground(null);
      ctx?.setCameraKeep(null);
      motionQuery?.removeEventListener('change', onMotionChange);
      motionQuery = null;
      ambient = null;
      fireflies = null;
      jumper.unmount();
      walker.stop();
      garden = ghost = shadow = marker = null;
      ctx = null;
    },

    debugState() {
      const pos = walker.pos;
      return {
        night: true,
        mirrored: MIRRORED,
        ghost: { x: pos.x, z: pos.z },
        ghostY,
        groundY: groundHeight(layout, pos),
        onJetty: onJetty(pos, MIRRORED),
        jettyEnd: start,
        jump: jumper.state(),
        target: walker.route ? (walker.route.at(-1) ?? null) : walker.target,
        houseOpacity: [...view.opacity],
        treeOpacity: [...view.treeOpacity],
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
