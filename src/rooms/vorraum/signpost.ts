import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
} from 'three';
import type { Signpost } from '../../core/garden';
import { PARK } from './palette';

export const signpostName = (index: number) => `signpost-${index}`;
export const pickIdForHouse = (house: number) => `house:${house}`;

const ARM_LENGTH = 1.7;
const ARM_HEIGHT = 0.34;
const ARM_STEP = 0.42; // vertical distance between two arms
const POST_TOP = 2.6;
const FACE_OFFSET = 0.036; // text plane in front of the plank (no z-fighting)
const CANVAS = { w: 256, h: 52 } as const;

/** Draws the sign text; the arrow tip is on the right (front face) or the left (back face). */
function drawLabel(
  canvas: HTMLCanvasElement,
  text: string,
  tip: 'left' | 'right',
): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { w, h } = CANVAS;
  c.fillStyle = new Color(PARK.path).getStyle();
  c.fillRect(0, 0, w, h);
  c.fillStyle = new Color(PARK.benchLeg).getStyle();
  // Arrow tip: a small triangle at the pointing end.
  const x = tip === 'right' ? w - 8 : 8;
  const dir = tip === 'right' ? -1 : 1;
  c.beginPath();
  c.moveTo(x, h / 2);
  c.lineTo(x + dir * 18, h / 2 - 12);
  c.lineTo(x + dir * 18, h / 2 + 12);
  c.closePath();
  c.fill();
  // Text, shrunk until it fits between the margin and the tip.
  let size = 30;
  c.font = `700 ${size}px system-ui, sans-serif`;
  const room = w - 56;
  while (c.measureText(text).width > room && size > 12) {
    size -= 2;
    c.font = `700 ${size}px system-ui, sans-serif`;
  }
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillText(text, tip === 'right' ? (w - 28) / 2 : (w + 28) / 2, h / 2 + 1);
}

interface Face {
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  house: number;
  text: string;
  tip: 'left' | 'right';
}

/** Signposts of the park: wooden posts with arms; each arm names a house and points to it. */
export interface Signposts {
  group: Group;
  /** Redraws all arm texts (e.g. after a language change). */
  setLabels(text: (house: number) => string): void;
  /** The text of every arm, in order (for tests). */
  labels(): string[];
}

export function buildSignposts(
  posts: readonly Signpost[],
  text: (house: number) => string,
): Signposts {
  const group = new Group();
  const faces: Face[] = [];
  // Posts fade one by one, so their materials are not shared with other posts.
  const wood = () => new MeshLambertMaterial({ color: PARK.trunk });
  const dark = () => new MeshLambertMaterial({ color: PARK.benchLeg });
  const plankGeo = new BoxGeometry(ARM_LENGTH, ARM_HEIGHT, 0.06);
  const tipGeo = new BoxGeometry(0.24, 0.24, 0.06);
  const faceGeo = new PlaneGeometry(ARM_LENGTH, ARM_HEIGHT);
  const poleGeo = new CylinderGeometry(0.08, 0.1, POST_TOP, 8);
  const capGeo = new BoxGeometry(0.24, 0.1, 0.24);

  posts.forEach((post, i) => {
    const g = new Group();
    g.name = signpostName(i);
    g.position.set(post.at.x, 0, post.at.z);
    const pole = new Mesh(poleGeo, wood());
    pole.position.y = POST_TOP / 2;
    const cap = new Mesh(capGeo, dark());
    cap.position.y = POST_TOP + 0.05;
    g.add(pole, cap);

    post.arms.forEach((arm, k) => {
      const a = new Group();
      a.position.y = POST_TOP - 0.4 - k * ARM_STEP;
      // The arm lies along local +x; turn it to point along the world direction.
      a.rotation.y = -arm.angle;
      a.userData['pick'] = pickIdForHouse(arm.house);
      const plank = new Mesh(plankGeo, wood());
      plank.position.x = ARM_LENGTH / 2 + 0.06;
      const tip = new Mesh(tipGeo, wood());
      tip.position.x = ARM_LENGTH + 0.06;
      tip.rotation.z = Math.PI / 4;
      a.add(plank, tip);
      for (const [tipSide, front] of [
        ['right', true],
        ['left', false],
      ] as const) {
        const canvas = document.createElement('canvas');
        canvas.width = CANVAS.w;
        canvas.height = CANVAS.h;
        const texture = new CanvasTexture(canvas);
        const face = new Mesh(faceGeo, new MeshBasicMaterial({ map: texture }));
        face.position.set(
          ARM_LENGTH / 2 + 0.06,
          0,
          front ? FACE_OFFSET : -FACE_OFFSET,
        );
        if (!front) face.rotation.y = Math.PI;
        a.add(face);
        faces.push({
          canvas,
          texture,
          house: arm.house,
          text: '',
          tip: tipSide,
        });
      }
      g.add(a);
    });
    group.add(g);
  });

  const setLabels = (t: (house: number) => string) => {
    for (const f of faces) {
      f.text = t(f.house);
      drawLabel(f.canvas, f.text, f.tip);
      f.texture.needsUpdate = true;
    }
  };
  setLabels(text);
  return {
    group,
    setLabels,
    labels: () => faces.filter((f) => f.tip === 'right').map((f) => f.text),
  };
}
