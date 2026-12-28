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
  SRGBColorSpace,
} from 'three';
import { PARK } from '../entrance/palette';

export interface SignOptions {
  /** First line is the title (bold), the others are the body (wrapped). */
  lines: string[];
  w: number;
  h: number;
  /** Plank centre height above the ground. */
  height?: number;
  /** Glowing night look (dark blue plank face, warm text) or the park day look. */
  night?: boolean;
  /** Pick id: a tap on the sign sends the ghost there. */
  pick?: string;
}

const css = (hex: number) => new Color(hex).getStyle();

function drawFace(o: SignOptions): CanvasTexture {
  const cw = 512;
  const ch = Math.round((cw * o.h) / o.w);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const c = canvas.getContext('2d');
  if (c) {
    const bg = o.night ? 0x16224f : PARK.path;
    const fg = o.night ? 0xffe6b8 : PARK.benchLeg;
    c.fillStyle = css(bg);
    c.fillRect(0, 0, cw, ch);
    c.strokeStyle = css(o.night ? 0xffcf80 : PARK.trunk);
    c.lineWidth = 8;
    c.strokeRect(4, 4, cw - 8, ch - 8);
    c.fillStyle = css(fg);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const [title = '', ...body] = o.lines;
    if (body.length === 0) {
      let size = Math.round(ch * 0.6);
      c.font = `800 ${size}px system-ui, sans-serif`;
      while (c.measureText(title).width > cw - 60 && size > 12) {
        size -= 4;
        c.font = `800 ${size}px system-ui, sans-serif`;
      }
      c.fillText(title, cw / 2, ch / 2 + 2);
    } else {
      c.font = '800 52px system-ui, sans-serif';
      c.fillText(title, cw / 2, 52);
      c.font = '600 38px system-ui, sans-serif';
      // Wrap the body words to the plank width.
      const words = body.join(' ').split(' ');
      const rows: string[] = [];
      let row = '';
      for (const w of words) {
        const next = row ? `${row} ${w}` : w;
        if (c.measureText(next).width > cw - 64 && row) {
          rows.push(row);
          row = w;
        } else row = next;
      }
      rows.push(row);
      rows.forEach((r, i) => c.fillText(r, cw / 2, 118 + i * 46));
    }
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A wooden post with a plank. It faces the iso camera (+x, +z). Origin at the foot. */
export function makeSign(o: SignOptions): Group {
  const g = new Group();
  const height = o.height ?? 1.5;
  const wood = new MeshLambertMaterial({ color: PARK.trunk });
  const post = new Mesh(
    new CylinderGeometry(0.06, 0.08, height + o.h / 2, 8),
    wood,
  );
  post.position.y = (height + o.h / 2) / 2;
  const plank = new Mesh(new BoxGeometry(o.w, o.h, 0.07), wood);
  plank.position.y = height;
  const texture = drawFace(o);
  const faceGeo = new PlaneGeometry(o.w - 0.08, o.h - 0.08);
  const faceMat = new MeshBasicMaterial({ map: texture });
  const front = new Mesh(faceGeo, faceMat);
  front.position.set(0, height, 0.037);
  const back = new Mesh(faceGeo, faceMat);
  back.position.set(0, height, -0.037);
  back.rotation.y = Math.PI;
  g.add(post, plank, front, back);
  g.rotation.y = Math.PI / 4;
  if (o.pick) g.userData['pick'] = o.pick;
  return g;
}
