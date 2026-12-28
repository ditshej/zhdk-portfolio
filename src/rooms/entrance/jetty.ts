import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Material,
} from 'three';
import type { Point } from '../../core/actions';
import { JETTY, JUMP_SIGN_PICK, jettySign } from '../../core/jetty';
import { mirrorPoint } from '../../core/mirror';
import { PARK } from './palette';

const SIGN_HEIGHT = 1.25;
const SIGN_BOARD = { w: 0.95, h: 0.42 };

/** The wooden jetty into the pond; mirrored with the park in the mirror garden. */
export function buildJetty(mirrored = false): Group {
  const place = (p: Point) => (mirrored ? mirrorPoint(p) : p);
  const group = new Group();
  group.name = 'jetty';
  const wood = new MeshLambertMaterial({ color: PARK.trunk });
  const length = JETTY.shoreX - JETTY.endX;
  const centre = place({
    x: (JETTY.shoreX + JETTY.endX) / 2,
    z: JETTY.z,
  });
  // The deck runs along x; mirrored along z.
  const deck = new Mesh(
    new BoxGeometry(
      mirrored ? JETTY.half * 2 : length,
      0.1,
      mirrored ? length : JETTY.half * 2,
    ),
    wood,
  );
  deck.position.set(centre.x, JETTY.deck - 0.05, centre.z);
  group.add(deck);
  const pile = new CylinderGeometry(0.07, 0.07, 0.7, 8);
  for (const along of [JETTY.endX + 0.1, (JETTY.shoreX + JETTY.endX) / 2]) {
    for (const sideZ of [-1, 1]) {
      const p = place({
        x: along,
        z: JETTY.z + sideZ * (JETTY.half - 0.08),
      });
      const m = new Mesh(pile, wood);
      m.position.set(p.x, JETTY.deck - 0.35, p.z);
      group.add(m);
    }
  }
  return group;
}

/** A sign texture with the text on a light board; null when there is no canvas (tests). */
function boardTexture(text: string, ink: string, paper: string) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.fillStyle = paper;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = ink;
  c.font = 'bold 56px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, canvas.width / 2, canvas.height / 2 + 3, 232);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export interface JumpSign {
  group: Group;
  /** Sets the written word (after a language change). */
  setText(text: string): void;
}

/**
 * The small "Jump" sign at the water end of the jetty: a post with a board that
 * faces the camera. A tap on it carries the pick id `jump-sign`.
 */
export function buildJumpSign(
  text: string,
  mirrored = false,
  glow = false,
): JumpSign {
  const group = new Group();
  group.name = 'jump-sign';
  group.userData['pick'] = JUMP_SIGN_PICK;
  const wood = new MeshLambertMaterial({ color: PARK.trunk });
  const post = new Mesh(new CylinderGeometry(0.05, 0.06, SIGN_HEIGHT, 8), wood);
  post.position.y = JETTY.deck + SIGN_HEIGHT / 2;
  const frame = new Mesh(
    new BoxGeometry(SIGN_BOARD.w + 0.1, SIGN_BOARD.h + 0.1, 0.05),
    wood,
  );
  const paper = glow ? '#ffe3a3' : '#fff8ec';
  const boardMaterial: Material = glow
    ? new MeshBasicMaterial({ color: 0xffffff })
    : new MeshLambertMaterial({ color: 0xffffff });
  const board = new Mesh(
    new PlaneGeometry(SIGN_BOARD.w, SIGN_BOARD.h),
    boardMaterial,
  );
  board.position.z = 0.04;
  const setText = (value: string) => {
    const old = (boardMaterial as MeshBasicMaterial).map;
    const map = boardTexture(value, '#5a3d2b', paper);
    (boardMaterial as MeshBasicMaterial).map = map;
    (boardMaterial as MeshBasicMaterial).needsUpdate = true;
    old?.dispose();
  };
  setText(text);
  const head = new Group();
  head.position.y = JETTY.deck + SIGN_HEIGHT - 0.1;
  // Faces the camera, which looks along (-1, -1).
  head.rotation.y = Math.PI / 4;
  head.add(frame, board);
  group.add(post, head);
  const at = jettySign(mirrored);
  group.position.set(at.x, 0, at.z);
  return { group, setText };
}

export interface Splash {
  group: Group;
  /** Plays the splash; `t` is seconds since the ghost touched the water. */
  update(t: number): void;
}

const SPLASH_TIME = 1.2;
const DROPLETS = 9;

/** Water rings and a few droplets where the ghost enters the pond. */
export function createSplash(at: Point, y: number, tint = 0xdcecf8): Splash {
  const group = new Group();
  group.name = 'splash';
  group.position.set(at.x, y, at.z);
  group.visible = false;
  const ringGeometry = new RingGeometry(0.9, 1, 32).rotateX(-Math.PI / 2);
  const rings = [0, 0.18].map((delay) => ({
    delay,
    mesh: new Mesh(
      ringGeometry,
      new MeshBasicMaterial({ color: tint, transparent: true, opacity: 0 }),
    ),
  }));
  for (const r of rings) group.add(r.mesh);
  const dropMaterial = new MeshBasicMaterial({
    color: tint,
    transparent: true,
    opacity: 1,
  });
  const dropGeometry = new SphereGeometry(0.07, 8, 6);
  const drops = Array.from({ length: DROPLETS }, (_, i) => {
    const a = (i / DROPLETS) * Math.PI * 2;
    const mesh = new Mesh(dropGeometry, dropMaterial);
    group.add(mesh);
    return { mesh, dx: Math.cos(a), dz: Math.sin(a), up: 2.2 + (i % 3) * 0.5 };
  });
  return {
    group,
    update(t) {
      group.visible = t >= 0 && t < SPLASH_TIME;
      if (!group.visible) return;
      for (const r of rings) {
        const k = Math.max(0, t - r.delay) / (SPLASH_TIME - r.delay);
        r.mesh.scale.setScalar(0.2 + k * 2.4);
        (r.mesh.material as MeshBasicMaterial).opacity = 0.8 * (1 - k);
      }
      for (const d of drops) {
        const s = Math.min(t, 0.7);
        d.mesh.position.set(
          d.dx * 0.5 * s,
          Math.max(0, d.up * s - 4.5 * s * s),
          d.dz * 0.5 * s,
        );
      }
      dropMaterial.opacity = Math.max(0, 1 - t / 0.8);
    },
  };
}
