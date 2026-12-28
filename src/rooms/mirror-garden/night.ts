import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Object3D,
} from 'three';
import type { Point } from '../../core/actions';
import { createRng, type House, type ParkLayout } from '../../core/garden';
import { JETTY } from '../../core/jetty';
import { lanternSpots, mirrorPoint } from '../../core/mirror';
import { NIGHT_TOKENS, PARK } from '../entrance/palette';
import { houseName } from '../entrance/scene';

const LANTERN_HEIGHT = 1.5;
const GLOW_RADIUS = 2.2;
const GLOW_Y = 0.07; // above the flowers, below the ghost's shadow disc
const FIREFLIES = 26;
const FIREFLY_SEED = 1083;

/** A soft round glow (white centre fading out); tinted by the material colour. */
function glowTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.35)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

/** Lanterns along the paths: a post, a warm bulb and a soft pool of light on the ground. */
export function buildLanterns(layout: ParkLayout): Group {
  const group = new Group();
  group.name = 'lanterns';
  const post = new MeshLambertMaterial({ color: NIGHT_TOKENS.lanternPost });
  const bulb = new MeshBasicMaterial({ color: NIGHT_TOKENS.warm });
  const map = glowTexture();
  const glow = new MeshBasicMaterial({
    color: NIGHT_TOKENS.warm,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: AdditiveBlending,
    ...(map ? { map } : {}),
  });
  const postGeometry = new CylinderGeometry(0.04, 0.06, LANTERN_HEIGHT, 8);
  const bulbGeometry = new SphereGeometry(0.15, 12, 8);
  const glowGeometry = new CircleGeometry(GLOW_RADIUS, 32).rotateX(
    -Math.PI / 2,
  );
  for (const p of lanternSpots(layout)) {
    const lantern = new Group();
    lantern.position.set(p.x, 0, p.z);
    const stem = new Mesh(postGeometry, post);
    stem.position.y = LANTERN_HEIGHT / 2;
    const lamp = new Mesh(bulbGeometry, bulb);
    lamp.position.y = LANTERN_HEIGHT + 0.12;
    const pool = new Mesh(glowGeometry, glow);
    pool.position.y = GLOW_Y;
    lantern.add(stem, lamp, pool);
    group.add(lantern);
  }
  return group;
}

/**
 * Warm window panes on the back and the two side walls of a house. They are
 * added to the house group, so they fade out with the house when it hides the ghost.
 */
function windowsOf(h: House): Group {
  const panes = new Group();
  panes.position.set(h.x, 0, h.z);
  panes.rotation.y = h.rotationY;
  // Own material: a house fades on its own.
  const material = new MeshBasicMaterial({
    color: NIGHT_TOKENS.warm,
    transparent: false,
    side: DoubleSide,
  });
  const geometry = new PlaneGeometry(0.55, 0.8);
  const OUT = 0.02;
  // In the frame of the house the door wall is at -z; every wall carries windows, the door wall one on each side of the door.
  const spots: [number, number, number, number][] = [
    [-0.8, 1.5, h.depth / 2 + OUT, 0],
    [0.8, 1.5, h.depth / 2 + OUT, 0],
    [h.width / 2 + OUT, 1.5, 0.3, Math.PI / 2],
    [-h.width / 2 - OUT, 1.5, 0.3, Math.PI / 2],
    [-1.15, 1.5, -h.depth / 2 - OUT, 0],
    [1.15, 1.5, -h.depth / 2 - OUT, 0],
  ];
  for (const [x, y, z, ry] of spots) {
    const pane = new Mesh(geometry, material);
    pane.position.set(x, y, z);
    pane.rotation.y = ry;
    panes.add(pane);
  }
  return panes;
}

/** Puts the lit windows into every house of the park group. */
export function addWindows(root: Object3D, layout: ParkLayout): void {
  for (const h of layout.houses) {
    root.getObjectByName(houseName(h.index))?.add(windowsOf(h));
  }
}

/** The wooden jetty into the pond, mirrored with the park. */
export function buildJetty(): Group {
  const group = new Group();
  group.name = 'jetty';
  const wood = new MeshLambertMaterial({ color: PARK.trunk });
  const length = JETTY.shoreX - JETTY.endX;
  const centre = mirrorPoint({
    x: (JETTY.shoreX + JETTY.endX) / 2,
    z: JETTY.z,
  });
  const deck = new Mesh(new BoxGeometry(JETTY.half * 2, 0.1, length), wood);
  deck.position.set(centre.x, JETTY.deck - 0.05, centre.z);
  group.add(deck);
  const pile = new CylinderGeometry(0.07, 0.07, 0.7, 8);
  for (const along of [JETTY.endX + 0.1, (JETTY.shoreX + JETTY.endX) / 2]) {
    for (const side of [-1, 1]) {
      const p = mirrorPoint({
        x: along,
        z: JETTY.z + side * (JETTY.half - 0.08),
      });
      const m = new Mesh(pile, wood);
      m.position.set(p.x, JETTY.deck - 0.35, p.z);
      group.add(m);
    }
  }
  return group;
}

export interface Fireflies {
  group: Group;
  /** Moves the lights; `time` in seconds. Without motion they hang still. */
  update(time: number, moving: boolean): void;
}

/** Little warm lights that drift above the park. */
export function createFireflies(layout: ParkLayout): Fireflies {
  const rnd = createRng(FIREFLY_SEED);
  const group = new Group();
  group.name = 'fireflies';
  const material = new MeshBasicMaterial({ color: NIGHT_TOKENS.firefly });
  const geometry = new SphereGeometry(0.06, 8, 6);
  const flies = Array.from({ length: FIREFLIES }, () => {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * (layout.plan.radius - 2);
    const centre: Point = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    const mesh = new Mesh(geometry, material);
    group.add(mesh);
    return {
      mesh,
      centre,
      phase: rnd() * Math.PI * 2,
      height: 0.6 + rnd() * 1.4,
      reach: 0.6 + rnd(),
    };
  });
  const update = (time: number, moving: boolean) => {
    flies.forEach((f) => {
      const t = moving ? time : 0;
      const a = t * 0.35 + f.phase;
      f.mesh.position.set(
        f.centre.x + Math.cos(a) * f.reach,
        f.height + 0.15 * Math.sin(a * 2.3),
        f.centre.z + Math.sin(a * 1.3) * f.reach,
      );
      const blink = moving ? 0.75 + 0.25 * Math.sin(t * 2.2 + f.phase * 3) : 1;
      f.mesh.scale.setScalar(blink);
    });
  };
  update(0, false);
  return { group, update };
}
