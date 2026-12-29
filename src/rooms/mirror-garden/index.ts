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
import { findPath } from '../../core/pathfind';
import { hidingHouses } from '../../core/occlusion';
import {
  approachSpots,
  infoInFront,
  type InfoPoint,
} from '../../core/infopoints';
import type { CardView, Room, RoomContext, RoomModule } from '../../core/room';
import type { TranslationKey } from '../../i18n';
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
import { createView, createWalker, type PickRoute } from '../entrance/walker';
import {
  blockers,
  clearRoomZone,
  FURNITURE,
  houseSigns,
  welcomeSign,
  type Furniture,
  type Sign,
} from './config';
import { buildLivingRoom, buildSign, pickId, type GlowSign } from './living';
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
  // Same park (seed, houses, plan) as the entrance garden, mirrored, without what grows
  // where the living room stands. No door opens here.
  const layout = clearRoomZone(
    mirrorLayout(layoutPark(PARK, HOUSES, FLOWER_SEED)),
  );
  const signs: Sign[] = [
    welcomeSign(),
    ...houseSigns(layout, (p) => canStand(layout, p)),
  ];
  const infoPoints: readonly (Furniture | Sign)[] = [...FURNITURE, ...signs];
  // What the ghost cannot walk through: trees, furniture, plants and the posts of the signs.
  const solid = { ...layout, trees: [...layout.trees, ...blockers(signs)] };
  const start = jettyEnd(MIRRORED);
  const landing = jettyLanding(MIRRORED);
  const facing = Math.atan2(landing.x - start.x, landing.z - start.z);
  const walker = createWalker(solid, MIRRORED);
  const view = createView(layout);
  const jumper = createJumper(solid, MIRRORED, 'entrance');
  let ctx: RoomContext | null = null;
  let garden: Group | null = null;
  let ghost: Group | null = null;
  let marker: Mesh | null = null;
  let shadow: Mesh | null = null;
  let ambient: Ambient | null = null;
  let fireflies: Fireflies | null = null;
  let motionQuery: MediaQueryList | null = null;
  let glowSigns: { sign: Sign; glow: GlowSign }[] = [];
  /** Text key of the open sentence (null: closed) and the id of the open card. */
  let dialog: TranslationKey | null = null;
  let cardOf: Furniture | null = null;
  /** A tap on an info point: walk to `pos`, look `heading`, then open it. */
  let pending: {
    ip: Furniture | Sign;
    pos: Point;
    heading: number;
  } | null = null;
  let stopLocale: (() => void) | null = null;
  let time = 0;
  let ghostY = 0;
  let shadowsOn = false;
  const motion = () => !prefersReducedMotion();
  const onMotionChange = () => ambient?.setEnabled(motion());

  const tight = (p: Point) => canStand(solid, p, WALKER_RADIUS + 0.06);
  const boardText = (c: RoomContext, s: Sign) => c.text(s.board);
  const cardView = (f: Furniture, c: RoomContext): CardView => ({
    color: f.color,
    title: c.text(f.title),
    text: c.text(f.text),
    closeLabel: c.text('mirror.card.close'),
  });
  const closeDialog = () => {
    dialog = null;
    ctx?.setDialog(null);
  };
  const closeCard = () => {
    cardOf = null;
    ctx?.setCard(null);
  };
  /** Opens an info point: a sign shows its sentence, furniture its large card. */
  const open = (ip: InfoPoint) => {
    if (!ctx) return;
    walker.stop();
    pending = null;
    ctx.clearTarget();
    if (ip.kind === 'sign') {
      const sign = signs.find((s) => s.id === ip.id);
      if (!sign) return;
      dialog = sign.text;
      ctx.setDialog(ctx.text(sign.text));
    } else {
      const f = FURNITURE.find((x) => x.id === ip.id);
      if (!f) return;
      cardOf = f;
      ctx.setCard(cardView(f, ctx));
    }
  };
  /**
   * The route to the spot in front of an info point. Furniture makes narrow ways, so it
   * searches with little room to spare (the ground tap's search keeps more and would stop short).
   */
  const routeTo = (from: Point, to: Point): Point[] => {
    const landing = jettyLanding(MIRRORED);
    const start = onJetty(from, MIRRORED) ? landing : from;
    const lead = start === from ? [] : [landing];
    const found = findPath(tight, start, to, { radius: solid.plan.radius });
    const last = found.at(-1) ?? start;
    const reached = Math.hypot(last.x - to.x, last.z - to.z) < 0.05;
    return reached ? [...lead, ...found] : [];
  };
  /** A tap on an info point: the route to the spot in front of it. */
  const onPick = (pick: string): PickRoute | null => {
    const found = jumper.pick(pick, walker);
    if (found) return found;
    const ip = infoPoints.find((i) => pickId(i.id) === pick);
    if (!ip) return null;
    // The first spot in front of it that can be walked to.
    for (const spot of approachSpots(ip, tight, walker.pos)) {
      const route = routeTo(walker.pos, spot.pos);
      const there =
        Math.hypot(walker.pos.x - spot.pos.x, walker.pos.z - spot.pos.z) < 0.05;
      if (route.length === 0 && !there) continue;
      pending = { ip, ...spot };
      return { route };
    }
    return null;
  };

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
      dialog = null;
      cardOf = null;
      pending = null;
      garden = buildPark(layout, NIGHT, MIRRORED);
      addWindows(garden, layout);
      garden.add(buildLivingRoom());
      glowSigns = signs.map((sign) => {
        const glow = buildSign(sign, boardText(context, sign));
        garden?.add(glow.group);
        return { sign, glow };
      });
      stopLocale = context.onLocale(() => {
        for (const g of glowSigns) g.glow.setText(boardText(context, g.sign));
        if (dialog) context.setDialog(context.text(dialog));
        if (cardOf) context.setCard(cardView(cardOf, context));
      });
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
      const moving = actions.move.x !== 0 || actions.move.y !== 0;
      if (cardOf || dialog) {
        // While a card or a sentence is open the ghost stands still; C/Escape closes it,
        // and so do E/Enter/Space and a tap on the text box (the card has its own X).
        if (actions.cancel || (dialog && actions.interact)) {
          closeDialog();
          closeCard();
        }
        walker.stop();
        if (actions.target || actions.pick) ctx.clearTarget();
      } else if (frame.jumping) {
        walker.stop();
        pending = null;
      } else {
        // Keys, a cancel or a tap on the ground drop a walk to an info point.
        if (moving || actions.cancel || (actions.target && !actions.pick))
          pending = null;
        walker.advance(ctx, dt, actions, onPick);
        if (!moving && actions.interact) {
          const ahead = infoInFront(infoPoints, walker.pos, walker.heading);
          if (ahead) open(ahead);
        }
        if (pending && walker.route === null) {
          // The walk ended: open it when we stand where we wanted to.
          const { ip, pos: spot, heading } = pending;
          pending = null;
          if (Math.hypot(walker.pos.x - spot.x, walker.pos.z - spot.z) < 0.45) {
            walker.heading = heading;
            open(ip);
          }
        }
      }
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
            if (!canStand(solid, point) && !onJetty(point, MIRRORED))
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
      ctx?.setDialog(null);
      ctx?.setCard(null);
      stopLocale?.();
      stopLocale = null;
      glowSigns = [];
      dialog = null;
      cardOf = null;
      pending = null;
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
        heading: walker.heading,
        infoPoints: infoPoints.map((i) => ({
          id: i.id,
          kind: i.kind,
          x: i.x,
          z: i.z,
          approach: approachSpots(i, tight, start)[0]?.pos ?? null,
        })),
        dialog: dialog && { key: dialog, text: ctx?.text(dialog) },
        card: cardOf && {
          id: cardOf.id,
          title: ctx?.text(cardOf.title),
          text: ctx?.text(cardOf.text),
        },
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
  hintKey: 'mirror.hint',
  hintTouchKey: 'mirror.hintTouch',
  exitTo: { room: 'entrance', labelKey: 'room.mirror-garden.back' },
};
