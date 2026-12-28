import {
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
} from 'three';
import type { Point } from '../../core/actions';
import { hashForRoom } from '../../core/router';
import { atDockEnd, DOCK, DOCK_END, WATER_POINT } from './dock';

/** DIT-1068: the jump into the pond, the splash, the fade and the arrival in the other room. */

let arrivalPending = false;
let veil: HTMLDivElement | null = null;

function fadeOut(color: string): void {
  if (veil) return;
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;z-index:50;pointer-events:none;opacity:0;transition:opacity .5s ease-in;background:${color}`;
  document.body.appendChild(el);
  veil = el;
  // Force a style flush, then fade in the veil.
  void el.offsetWidth;
  el.style.opacity = '1';
}

function fadeIn(): void {
  const el = veil;
  if (!el) return;
  veil = null;
  el.style.transition = 'opacity .8s ease-out';
  requestAnimationFrame(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 900);
  });
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** 0 = no shadow, 1 = full shadow. */
  shadow: number;
}

export interface DockPlay {
  /** Moves the splash and the jump; returns a pose while the jump or the arrival runs. */
  update(dt: number, pos: Point): Pose | null;
  /** Starts the jump (the ghost stands at the end of the jetty). */
  jump(from: Point): void;
  readonly busy: boolean;
  /** True when this room was entered by a jump. */
  readonly arrived: boolean;
  dispose(): void;
}

interface RingFx {
  mesh: Mesh;
  born: number;
}
interface Drop {
  mesh: Mesh;
  vx: number;
  vy: number;
  vz: number;
  born: number;
}

const JUMP_TIME = 0.75;
const SINK_TIME = 0.35;
const NAVIGATE_AT = 1.55;
const HOLD = 0.45; // standing at the end of the jetty before the ghost jumps
const RISE_TIME = 0.9;
const HOP_TIME = 0.6;

const ease = (u: number) => 1 - (1 - u) * (1 - u);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

export function createDockPlay(opts: {
  /** Parent of the splash (logic coordinates, same frame as the dock). */
  parent: Group;
  destination: string;
  /** Colour of the fade (CSS). */
  veil: string;
  ringColor: number;
}): DockPlay {
  const fx = new Group();
  opts.parent.add(fx);
  const rings: RingFx[] = [];
  const drops: Drop[] = [];
  const ringGeo = new RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2);
  const dropGeo = new SphereGeometry(0.07, 8, 6);
  const dropMat = new MeshBasicMaterial({ color: opts.ringColor });
  let clock = 0;
  let state: 'idle' | 'jump' | 'arrive' = 'idle';
  let t = 0;
  let from: Point = DOCK_END;
  let splashed = false;
  let navigated = false;
  let armed = true;
  let hold = 0;
  const arrived = arrivalPending;
  if (arrived) {
    arrivalPending = false;
    state = 'arrive';
    armed = false;
    fadeIn();
  }

  const splash = (at: Point, rings3 = 3) => {
    for (let i = 0; i < rings3; i++) {
      const mesh = new Mesh(
        ringGeo,
        new MeshBasicMaterial({
          color: opts.ringColor,
          transparent: true,
          depthWrite: false,
        }),
      );
      mesh.position.set(at.x, 0.06 + i * 0.002, at.z);
      mesh.scale.setScalar(0.01);
      fx.add(mesh);
      rings.push({ mesh, born: clock + i * 0.18 });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + i;
      const mesh = new Mesh(dropGeo, dropMat);
      mesh.position.set(at.x, 0.1, at.z);
      fx.add(mesh);
      drops.push({
        mesh,
        vx: Math.cos(a) * (0.7 + (i % 3) * 0.35),
        vz: Math.sin(a) * (0.7 + (i % 3) * 0.35),
        vy: 3 + (i % 4) * 0.6,
        born: clock,
      });
    }
  };

  const updateFx = () => {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      if (!r) continue;
      const age = clock - r.born;
      if (age < 0) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      const k = age / 1.1;
      if (k >= 1) {
        r.mesh.removeFromParent();
        (r.mesh.material as MeshBasicMaterial).dispose();
        rings.splice(i, 1);
        continue;
      }
      r.mesh.scale.setScalar(0.3 + k * 2.4);
      (r.mesh.material as MeshBasicMaterial).opacity = 0.85 * (1 - k);
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      if (!d) continue;
      const age = clock - d.born;
      const y = 0.1 + d.vy * age - 4.9 * age * age;
      if (y < 0.05 && age > 0.1) {
        d.mesh.removeFromParent();
        drops.splice(i, 1);
        continue;
      }
      d.mesh.position.set(
        WATER_POINT.x + d.vx * age,
        y,
        WATER_POINT.z + d.vz * age,
      );
    }
  };

  const startJump = (at: Point) => {
    if (state !== 'idle') return;
    state = 'jump';
    t = 0;
    from = at;
    splashed = false;
    navigated = false;
  };

  return {
    get busy() {
      return state !== 'idle';
    },
    arrived,
    jump: startJump,

    update(dt, pos) {
      clock += dt;
      updateFx();
      if (state === 'idle') {
        if (!atDockEnd(pos)) {
          armed = true;
          hold = 0;
        } else if (armed) {
          hold += dt;
          if (hold > HOLD) startJump(pos);
        }
        return null;
      }
      t += dt;
      if (state === 'jump') {
        const u = Math.min(t / JUMP_TIME, 1);
        const away = Math.atan2(WATER_POINT.x - from.x, WATER_POINT.z - from.z);
        if (u >= 1 && !splashed) {
          splashed = true;
          splash(WATER_POINT);
        }
        if (u > 0.78) fadeOut(opts.veil);
        if (t >= NAVIGATE_AT && !navigated) {
          navigated = true;
          arrivalPending = true;
          window.location.hash = hashForRoom(opts.destination);
        }
        const sink = Math.min(Math.max((t - JUMP_TIME) / SINK_TIME, 0), 1);
        return {
          x: lerp(from.x, WATER_POINT.x, ease(u)),
          z: lerp(from.z, WATER_POINT.z, ease(u)),
          y:
            0.4 +
            DOCK.deck * (1 - u) +
            1.5 * Math.sin(Math.PI * u) -
            0.9 * u * u * u -
            1.5 * sink,
          heading: away + u * Math.PI * 2,
          shadow: 1 - u,
        };
      }
      // arrive: rise out of the water, then hop onto the end of the jetty.
      if (t < RISE_TIME) {
        const u = t / RISE_TIME;
        if (!splashed) {
          splashed = true;
          splash(WATER_POINT);
        }
        return {
          x: WATER_POINT.x,
          z: WATER_POINT.z,
          y: -1.3 + 1.5 * ease(u),
          heading: Math.atan2(DOCK_END.x - WATER_POINT.x, 0.01) + u * 2,
          shadow: 0,
        };
      }
      const u = Math.min((t - RISE_TIME) / HOP_TIME, 1);
      if (u >= 1) {
        state = 'idle';
        hold = 0;
      }
      return {
        x: lerp(WATER_POINT.x, DOCK_END.x, ease(u)),
        z: lerp(WATER_POINT.z, DOCK_END.z, ease(u)),
        y: 0.2 + DOCK.deck * u + 0.9 * Math.sin(Math.PI * u) * (1 - 0.3 * u),
        heading: Math.atan2(DOCK_END.x - WATER_POINT.x, 0.01),
        shadow: u,
      };
    },

    dispose() {
      fx.removeFromParent();
      // The veil of a jump stays until the other room is mounted; any other exit clears it.
      if (!navigated) fadeIn();
      for (const r of rings) (r.mesh.material as MeshBasicMaterial).dispose();
      ringGeo.dispose();
      dropGeo.dispose();
      dropMat.dispose();
    },
  };
}
