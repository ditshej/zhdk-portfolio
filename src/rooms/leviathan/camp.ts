import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';
import type { Point } from '../../core/actions';
import { SHAMAN, FIRE } from './config';
import { COLORS } from './palette';

const lambert = (color: number) => new MeshLambertMaterial({ color });

export interface Camp {
  group: Group;
  /** Moves the flames and the waving arm; `still` keeps them calm (reduced motion). */
  animate(t: number, still: boolean): void;
}

/** Logs in a ring, stones around them and three flames that flicker. */
function campfire(): {
  group: Group;
  animate(t: number, still: boolean): void;
} {
  const g = new Group();
  g.userData['role'] = 'campfire';
  const stone = lambert(COLORS.rock);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new Mesh(new IcosahedronGeometry(0.2, 0), stone);
    m.position.set(Math.cos(a) * 0.78, 0.1, Math.sin(a) * 0.78);
    m.rotation.set(i, i * 2, 0);
    g.add(m);
  }
  const wood = lambert(COLORS.trunk);
  for (let i = 0; i < 3; i++) {
    const log = new Mesh(new CylinderGeometry(0.09, 0.09, 1, 8), wood);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 3) * Math.PI;
    log.position.y = 0.12;
    g.add(log);
  }
  const flames: Mesh[] = [];
  const colors = [0xff7a3d, 0xffb347, 0xfff0a0];
  colors.forEach((c, i) => {
    const flame = new Mesh(
      new ConeGeometry(0.34 - i * 0.08, 1.1 - i * 0.25, 8),
      new MeshBasicMaterial({ color: c }),
    );
    flame.position.y = 0.2 + (1.1 - i * 0.25) / 2;
    flame.userData['baseY'] = flame.position.y;
    flames.push(flame);
    g.add(flame);
  });
  g.position.set(FIRE.x, 0, FIRE.z);
  const animate = (t: number, still: boolean): void => {
    flames.forEach((f, i) => {
      const k = still
        ? 1
        : 1 + 0.16 * Math.sin(t * 9 + i * 2.1) + 0.08 * Math.sin(t * 17 + i);
      f.scale.set(1 + (1 - k) * 0.4, k, 1 + (1 - k) * 0.4);
      f.position.y = (f.userData['baseY'] as number) - (1 - k) * 0.2;
    });
  };
  return { group: g, animate };
}

/** A shaman in a robe with a feather headdress and a staff; the right arm waves. Looks along local +z. */
function shaman(): { group: Group; animate(t: number, still: boolean): void } {
  const g = new Group();
  g.userData['role'] = 'shaman';
  const robe = new Mesh(new ConeGeometry(0.5, 1.5, 12), lambert(0x8a5fb0));
  robe.position.y = 0.75;
  const head = new Mesh(new SphereGeometry(0.24, 14, 10), lambert(0xf1c9a5));
  head.position.y = 1.7;
  const band = new Mesh(
    new CylinderGeometry(0.255, 0.255, 0.07, 14),
    lambert(0xd8b24a),
  );
  band.position.y = 1.82;
  g.add(robe, head, band);
  const featherColors = [0xe85d4a, 0xf2c14e, 0x4aa3c8];
  featherColors.forEach((c, i) => {
    const f = new Mesh(new BoxGeometry(0.06, 0.4, 0.02), lambert(c));
    f.position.set((i - 1) * 0.12, 2.1, -0.04);
    f.rotation.z = (1 - i) * 0.3;
    g.add(f);
  });
  for (const x of [-0.09, 0.09]) {
    const eye = new Mesh(
      new SphereGeometry(0.03, 6, 6),
      new MeshBasicMaterial({ color: 0x2c2c2c }),
    );
    eye.position.set(x, 1.73, 0.22);
    g.add(eye);
  }
  const staff = new Mesh(
    new CylinderGeometry(0.04, 0.05, 2.1, 8),
    lambert(COLORS.trunk),
  );
  staff.position.set(-0.55, 1.05, 0.1);
  const orb = new Mesh(new SphereGeometry(0.12, 10, 8), lambert(0x4aa3c8));
  orb.position.set(-0.55, 2.15, 0.1);
  g.add(staff, orb);
  // The arm hangs from the shoulder; waving turns it around the pivot.
  const arm = new Group();
  const sleeve = new Mesh(
    new CylinderGeometry(0.09, 0.12, 0.7, 8),
    lambert(0x8a5fb0),
  );
  sleeve.position.y = 0.3;
  const hand = new Mesh(new SphereGeometry(0.1, 8, 8), lambert(0xf1c9a5));
  hand.position.y = 0.68;
  arm.add(sleeve, hand);
  arm.position.set(0.42, 1.4, 0);
  g.add(arm);
  g.position.set(SHAMAN.x, 0, SHAMAN.z);
  const animate = (t: number, still: boolean): void => {
    // Raised arm that swings sideways in a loop; resting down when still.
    arm.rotation.z = still ? -0.5 : -2.5 + 0.35 * Math.sin(t * 5);
  };
  return { group: g, animate };
}

/** Turns the shaman towards a point (he faces the walker's side). */
export function faceShaman(camp: Camp, towards: Point): void {
  const s = camp.group.children.find((c) => c.userData['role'] === 'shaman');
  if (s) s.rotation.y = Math.atan2(towards.x - SHAMAN.x, towards.z - SHAMAN.z);
}

export function createCamp(): Camp {
  const fire = campfire();
  const man = shaman();
  const group = new Group();
  group.add(fire.group, man.group);
  return {
    group,
    animate(t, still) {
      fire.animate(t, still);
      man.animate(t, still);
    },
  };
}
