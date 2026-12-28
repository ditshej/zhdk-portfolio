import type { Group } from 'three';
import type { ActionState } from '../../core/actions';
import {
  atJettyEnd,
  FRESH_DWELL,
  JUMP_DURATION,
  JUMP_SIGN_PICK,
  jettyEnd,
  jettyWalkPath,
  jumpPoint,
  splashPoint,
  stepDwell,
  type Dwell,
} from '../../core/jetty';
import type { ParkLayout } from '../../core/garden';
import type { RoomContext } from '../../core/room';
import {
  buildJetty,
  buildJumpSign,
  createSplash,
  type JumpSign,
  type Splash,
} from './jetty';
import type { GardenWalker, PickRoute } from './walker';

/** Seconds after the splash until the room is left (the veil is black by then). */
const AFTER_SPLASH = 0.45;
/** The veil starts to close at this part of the arc. */
const FADE_START = 0.55;
/** Seconds the picture takes to clear after arriving, and the ghost to rise from the water. */
const ARRIVE_TIME = 0.8;
const ARRIVE_DEPTH = 0.9;
const WATER_Y = 0.02;

/** What the room shows of the ghost while the jump or the arrival runs. */
export interface JumpFrame {
  /** True while the ghost flies: the room does not walk it. */
  jumping: boolean;
  /** Position on the arc (only while jumping). */
  pose: { x: number; y: number; z: number; heading: number } | null;
  /** Height added to the ghost while it climbs out of the water on arrival (<= 0). */
  lift: number;
}

export interface Jumper {
  /** Builds the jetty, sign and splash into the park group. */
  mount(ctx: RoomContext, garden: Group, arrived: boolean): void;
  /** A tap on the sign leads to the end of the jetty; other picks are not handled. */
  pick(pick: string, walker: GardenWalker): PickRoute | null;
  update(
    ctx: RoomContext,
    dt: number,
    walker: GardenWalker,
    actions: ActionState,
  ): JumpFrame;
  unmount(): void;
  state(): {
    jumping: boolean;
    dwell: number;
    armed: boolean;
    wantJump: boolean;
  };
}

/**
 * The jetty with the "Jump" sign and the jump into the pond, for both gardens.
 * Standing at the water end for about a second, or a tap on the sign, starts the jump;
 * after the splash and the fade the room switches to `destination`.
 */
export function createJumper(
  layout: ParkLayout,
  mirrored: boolean,
  destination: string,
): Jumper {
  let sign: JumpSign | null = null;
  let splash: Splash | null = null;
  let stopLocale: (() => void) | null = null;
  let dwell: Dwell = FRESH_DWELL;
  let wantJump = false;
  let jump: number | null = null; // seconds since take-off
  let left = false;
  let arrive: number | null = null; // seconds since arrival
  return {
    mount(ctx, garden, arrived) {
      dwell = FRESH_DWELL;
      wantJump = false;
      jump = null;
      left = false;
      arrive = arrived ? 0 : null;
      if (arrived) ctx.setFade(1);
      sign = buildJumpSign(ctx.text('jetty.jump'), mirrored, mirrored);
      const at = splashPoint(mirrored);
      splash = createSplash(at, WATER_Y + 0.06, mirrored ? 0x8fa6d8 : 0xdcecf8);
      garden.add(buildJetty(mirrored), sign.group, splash.group);
      stopLocale = ctx.onLocale(() => sign?.setText(ctx.text('jetty.jump')));
    },

    pick(pick, walker) {
      if (pick !== JUMP_SIGN_PICK || jump !== null) return null;
      wantJump = true;
      return {
        route: jettyWalkPath(layout, walker.pos, jettyEnd(mirrored), mirrored),
      };
    },

    update(ctx, dt, walker, actions) {
      let lift = 0;
      if (arrive !== null) {
        arrive += dt;
        const k = Math.min(1, arrive / ARRIVE_TIME);
        const eased = k * k * (3 - 2 * k);
        ctx.setFade(1 - eased);
        lift = -ARRIVE_DEPTH * (1 - eased);
        if (k >= 1) arrive = null;
      }
      if (jump !== null) {
        jump += dt;
        const t = Math.min(1, jump / JUMP_DURATION);
        const p = jumpPoint(t, mirrored);
        const q = jumpPoint(Math.min(1, t + 0.02), mirrored);
        const heading =
          q.x === p.x && q.z === p.z
            ? walker.heading
            : Math.atan2(q.x - p.x, q.z - p.z);
        splash?.update(jump - JUMP_DURATION * 0.92);
        ctx.setFade(
          Math.min(1, Math.max(0, (t - FADE_START) / (1 - FADE_START))),
        );
        if (jump >= JUMP_DURATION + AFTER_SPLASH && !left) {
          left = true;
          ctx.clearTarget();
          ctx.goTo(destination);
        }
        return { jumping: true, pose: { ...p, heading }, lift: 0 };
      }
      const atEnd = atJettyEnd(walker.pos, mirrored);
      // A tap on the sign counts only while the walk to the end goes on.
      if (wantJump && (actions.cancel || (!atEnd && walker.route === null)))
        wantJump = false;
      const step = stepDwell(dwell, atEnd, dt);
      dwell = step.dwell;
      const goNow = atEnd && walker.route === null && (step.ready || wantJump);
      if (goNow) {
        jump = 0;
        wantJump = false;
        walker.stop();
        ctx.clearTarget();
        return { jumping: true, pose: null, lift };
      }
      return { jumping: false, pose: null, lift };
    },

    unmount() {
      stopLocale?.();
      stopLocale = null;
      sign = null;
      splash = null;
    },

    state() {
      return {
        jumping: jump !== null,
        dwell: dwell.time,
        armed: dwell.armed,
        wantJump,
      };
    },
  };
}
