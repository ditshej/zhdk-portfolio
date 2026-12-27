import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  RedFormat,
  RepeatWrapping,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TranslationKey } from '../../i18n';
import { frameAt } from './scene';
import { RADIUS, type Variant } from './variants';

/** Height of the sphere surface in a unit direction. */
export type SurfaceFn = (direction: Vector3) => number;
export type StyleKind = 'sphere' | 'item' | 'ghost';

export interface StyleContext {
  variant: Variant;
  surface: SurfaceFn;
}

/**
 * One look of the spiral room. The scene builds plain pastel meshes (Lambert, one
 * `userData.role` per mesh: sphere, path, dot, else item); `restyle` then swaps the
 * materials and adds what the look needs (outlines, shadows, glow). Logic is shared.
 */
export interface Style {
  id: string;
  titleKey: TranslationKey;
  /** Scene background colour; null keeps the page colour. */
  background: number | null;
  /** Optional bumps of the sphere (added to the radius, away from the path). */
  bump?: (direction: Vector3) => number;
  lights(): Group;
  restyle(root: Object3D, kind: StyleKind, ctx: StyleContext): void;
}

const meshesOf = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh) out.push(o);
  });
  return out;
};
const roleOf = (m: Mesh): string =>
  (m.userData['role'] as string | undefined) ?? 'item';
const hexOf = (m: Mesh): number =>
  (m.material as MeshLambertMaterial).color.getHex();
const sizeOf = (m: Mesh): number => {
  m.geometry.computeBoundingSphere();
  return m.geometry.boundingSphere?.radius ?? 0;
};
/** Looks like a mesh swap per colour: one material per colour and role. */
function swapper(make: (hex: number, role: string, m: Mesh) => Material) {
  const cache = new Map<string, Material>();
  return (m: Mesh): void => {
    const hex = hexOf(m);
    const role = roleOf(m);
    const key = `${role}:${hex}`;
    let mat = cache.get(key);
    if (!mat) {
      mat = make(hex, role, m);
      cache.set(key, mat);
    }
    m.material = mat;
  };
}
const tubeOf = (m: Mesh, radius: number, segments = 6): TubeGeometry => {
  const p = (m.geometry as TubeGeometry).parameters;
  return new TubeGeometry(
    p.path,
    p.tubularSegments,
    radius,
    segments,
    p.closed,
  );
};

// ---------- S1 pastel (reference, as in the element library) ----------

const pastel: Style = {
  id: 'creativity-s1',
  titleKey: 'room.creativity-s1.title',
  background: null,
  lights() {
    const sun = new DirectionalLight(0xffffff, 1.2);
    sun.position.set(-4, 10, 6);
    const g = new Group();
    g.add(new AmbientLight(0xffffff, 1.6), sun);
    return g;
  },
  restyle() {},
};

// ---------- S2 toon / cel ----------

let steps: DataTexture | null = null;
/** Three hard light steps. */
function toonSteps(): DataTexture {
  if (!steps) {
    steps = new DataTexture(new Uint8Array([100, 175, 255]), 3, 1, RedFormat);
    steps.minFilter = steps.magFilter = NearestFilter;
    steps.generateMipmaps = false;
    steps.needsUpdate = true;
  }
  return steps;
}
/** Few colours: every colour becomes the nearest of these. */
const TOON_PALETTE = [
  0x8fb8e0, 0xf6f0e2, 0xf08a78, 0xf2c14e, 0x2e7d82, 0x6dbf9a,
];
function nearest(hex: number, palette: readonly number[]): number {
  const c = new Color(hex);
  let best = palette[0] ?? hex;
  let bestD = Infinity;
  for (const q of palette) {
    const o = new Color(q);
    const d = (c.r - o.r) ** 2 + (c.g - o.g) ** 2 + (c.b - o.b) ** 2;
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}
const INK = 0x1b2b3a;

const toon: Style = {
  id: 'creativity-s2',
  titleKey: 'room.creativity-s2.title',
  background: null,
  lights() {
    const sun = new DirectionalLight(0xffffff, 2.4);
    sun.position.set(-4, 10, 6);
    const g = new Group();
    g.add(new AmbientLight(0xffffff, 1.3), sun);
    return g;
  },
  restyle(root) {
    const meshes = meshesOf(root);
    const swap = swapper(
      (hex) =>
        new MeshToonMaterial({
          color: nearest(hex, TOON_PALETTE),
          gradientMap: toonSteps(),
        }),
    );
    const ink = new MeshBasicMaterial({ color: INK, side: BackSide });
    const flatInk = new MeshBasicMaterial({ color: INK });
    for (const m of meshes) {
      const role = roleOf(m);
      swap(m);
      if (role === 'dot') continue;
      if (role === 'path') {
        // A thicker dark tube below the light one shows as an outline.
        const outline = new Mesh(tubeOf(m, 0.15), flatInk);
        outline.userData['role'] = 'outline';
        m.add(outline);
        continue;
      }
      const r = sizeOf(m);
      if (r < 0.1) continue;
      // Inverted hull: a slightly larger copy seen from the inside.
      const hull = new Mesh(m.geometry, ink);
      hull.scale.setScalar(role === 'sphere' ? 1.012 : 1 + 0.035 / r);
      m.add(hull);
    }
  },
};

// ---------- S3 paper / paper cut ----------

let grain: CanvasTexture | null = null;
/** Procedural paper grain (noise), made once. */
function paperGrain(): CanvasTexture {
  if (!grain) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c2d = canvas.getContext('2d');
    if (c2d) {
      const img = c2d.createImageData(size, size);
      let seed = 11;
      for (let i = 0; i < size * size; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        const v = 226 + ((seed >>> 24) % 30);
        img.data.set([v, v, v, 255], i * 4);
      }
      c2d.putImageData(img, 0, 0);
    }
    grain = new CanvasTexture(canvas);
    grain.wrapS = grain.wrapT = RepeatWrapping;
    grain.repeat.set(5, 5);
  }
  return grain;
}

/** A flat strip lying on the sphere along the path. */
function ribbon(variant: Variant, width: number, lift: number): BufferGeometry {
  const n = 480;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * variant.shape.length;
    const { p, n: side } = frameAt(variant, s);
    for (const k of [-1, 1]) {
      const v = p
        .clone()
        .multiplyScalar(RADIUS + lift)
        .addScaledVector(side, (k * width) / 2);
      pos.push(v.x, v.y, v.z);
      nor.push(p.x, p.y, p.z);
      uv.push(k > 0 ? 1 : 0, s * 0.4);
    }
    if (i < n) {
      const a = i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

const paper: Style = {
  id: 'creativity-s3',
  titleKey: 'room.creativity-s3.title',
  background: null,
  lights() {
    const sun = new DirectionalLight(0xffffff, 0.7);
    sun.position.set(-4, 10, 6);
    const g = new Group();
    g.add(new AmbientLight(0xffffff, 2.3), sun);
    return g;
  },
  restyle(root, _kind, { variant }) {
    const swap = swapper(
      (hex) =>
        new MeshLambertMaterial({
          color: hex,
          map: paperGrain(),
          side: DoubleSide,
        }),
    );
    const shadow = (alpha: number) =>
      new MeshBasicMaterial({
        color: 0x1b2b3a,
        transparent: true,
        opacity: alpha,
        depthWrite: false,
      });
    const soft = [shadow(0.1), shadow(0.07)];
    for (const m of meshesOf(root)) {
      const role = roleOf(m);
      swap(m);
      if (role === 'dot' || role === 'sphere') continue;
      if (role === 'path') {
        // The spiral is a paper strip with a narrower strip on top and a soft shadow below.
        m.geometry = ribbon(variant, 0.36, 0.03);
        const top = new Mesh(
          ribbon(variant, 0.12, 0.05),
          new MeshLambertMaterial({
            color: 0xff9f8f,
            map: paperGrain(),
            side: DoubleSide,
          }),
        );
        const under = new Mesh(ribbon(variant, 0.6, 0.012), shadow(0.18));
        m.add(top, under);
        continue;
      }
      if (sizeOf(m) < 0.1) continue;
      // Soft drop shadow: two larger, faint copies shifted a little.
      [1.05, 1.12].forEach((scale, i) => {
        const copy = new Mesh(m.geometry, soft[i]);
        copy.scale.setScalar(scale);
        copy.position.set(0.05, -0.03, -0.04);
        m.add(copy);
      });
    }
  },
};

// ---------- S4 clay ----------

const CLAY = new Color(0xe0a878);
const clay: Style = {
  id: 'creativity-s4',
  titleKey: 'room.creativity-s4.title',
  background: null,
  bump: (d) =>
    0.07 * Math.sin(2.1 * d.x + 0.6) * Math.sin(1.7 * d.y + 1.1) +
    0.05 * Math.sin(3.1 * d.z + 2 * d.x),
  lights() {
    const sun = new DirectionalLight(0xffd2a0, 1.9);
    sun.position.set(-4, 10, 6);
    const g = new Group();
    // A dark warm ground colour gives the soft, occluded look under the shapes.
    g.add(new HemisphereLight(0xfff1dc, 0x7a4e34, 1.5), sun);
    return g;
  },
  restyle(root, _kind, { surface }) {
    const swap = swapper(
      (hex) =>
        new MeshStandardMaterial({
          color: new Color(hex).lerp(CLAY, 0.22),
          roughness: 1,
          metalness: 0,
        }),
    );
    for (const m of meshesOf(root)) {
      const role = roleOf(m);
      swap(m);
      if (role === 'sphere') {
        // A slightly uneven ball.
        const g = m.geometry.clone();
        g.deleteAttribute('normal');
        g.deleteAttribute('uv');
        const merged = mergeVertices(g, 1e-4);
        const p = merged.getAttribute('position');
        const v = new Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).normalize();
          v.multiplyScalar(surface(v));
          p.setXYZ(i, v.x, v.y, v.z);
        }
        merged.computeVertexNormals();
        m.geometry = merged;
      } else if (role === 'path') {
        m.geometry = tubeOf(m, 0.14, 10);
      } else if (m.geometry instanceof BoxGeometry) {
        const { width, height, depth } = m.geometry.parameters;
        m.geometry = new RoundedBoxGeometry(width, height, depth, 3, 0.06);
      }
    }
  },
};

// ---------- S5 night / neon ----------

/** Bright, saturated version of a colour. */
function glowOf(hex: number): Color {
  const hsl = { h: 0, s: 0, l: 0 };
  new Color(hex).getHSL(hsl);
  return new Color().setHSL(hsl.h, 1, 0.6);
}
const glowMaterial = (color: number | Color, alpha: number) =>
  new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: alpha,
    blending: AdditiveBlending,
    depthWrite: false,
  });

/** Latitude and longitude lines of the sphere. */
function gridLines(): LineSegments {
  const pos: number[] = [];
  const r = RADIUS + 0.005;
  const seg = 48;
  const point = (lat: number, lon: number): [number, number, number] => [
    r * Math.cos(lat) * Math.cos(lon),
    r * Math.sin(lat),
    r * Math.cos(lat) * Math.sin(lon),
  ];
  for (let i = 1; i < 12; i++) {
    const lat = -Math.PI / 2 + (i / 12) * Math.PI;
    for (let k = 0; k < seg; k++) {
      pos.push(
        ...point(lat, (k / seg) * Math.PI * 2),
        ...point(lat, ((k + 1) / seg) * Math.PI * 2),
      );
    }
  }
  for (let j = 0; j < 16; j++) {
    const lon = (j / 16) * Math.PI * 2;
    for (let k = 0; k < seg; k++) {
      pos.push(
        ...point(-Math.PI / 2 + (k / seg) * Math.PI, lon),
        ...point(-Math.PI / 2 + ((k + 1) / seg) * Math.PI, lon),
      );
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return new LineSegments(
    g,
    new LineBasicMaterial({
      color: 0x5a2cc8,
      transparent: true,
      opacity: 0.45,
    }),
  );
}

const neon: Style = {
  id: 'creativity-s5',
  titleKey: 'room.creativity-s5.title',
  background: 0x070716,
  lights() {
    const glow = new DirectionalLight(0xff6ad5, 0.7);
    glow.position.set(-4, 10, 6);
    const g = new Group();
    g.add(new AmbientLight(0x7080ff, 0.9), glow);
    return g;
  },
  restyle(root, kind) {
    if (kind === 'ghost') {
      for (const m of meshesOf(root)) {
        const mat = m.material as MeshLambertMaterial;
        mat.emissive.set(mat.color).multiplyScalar(0.55);
      }
      // A light halo around the ghost.
      for (const [r, a] of [
        [0.62, 0.16],
        [0.95, 0.07],
      ] as const) {
        const halo = new Mesh(
          new SphereGeometry(r, 16, 12),
          glowMaterial(0x7ff0ff, a),
        );
        halo.position.y = 0.5;
        root.add(halo);
      }
      return;
    }
    const swap = swapper((hex, role) => {
      const c = glowOf(hex);
      if (role === 'sphere')
        return new MeshStandardMaterial({
          color: 0x14143a,
          emissive: 0x0a0a24,
          roughness: 0.7,
        });
      if (role === 'path') return new MeshBasicMaterial({ color: 0x39f0ff });
      if (role === 'dot')
        return new MeshBasicMaterial({
          color: c,
          transparent: true,
          opacity: 0.75,
        });
      return new MeshStandardMaterial({
        color: c.clone().multiplyScalar(0.3),
        emissive: c,
        emissiveIntensity: 0.9,
        roughness: 0.6,
      });
    });
    const halo = [
      glowMaterial(0x39f0ff, 0.2),
      glowMaterial(0x39f0ff, 0.08),
    ] as const;
    const shell = new Map<number, Material>();
    for (const m of meshesOf(root)) {
      const role = roleOf(m);
      const hex = hexOf(m);
      swap(m);
      if (role === 'sphere') {
        root.add(gridLines());
      } else if (role === 'path') {
        // Fake glow: wider, additive tubes around the line (no post effect, cheap on phones).
        m.add(
          new Mesh(tubeOf(m, 0.22, 8), halo[0]),
          new Mesh(tubeOf(m, 0.4, 8), halo[1]),
        );
      } else if (role === 'item' && sizeOf(m) >= 0.1) {
        let mat = shell.get(hex);
        if (!mat) {
          mat = glowMaterial(glowOf(hex), 0.16);
          shell.set(hex, mat);
        }
        const copy = new Mesh(m.geometry, mat);
        copy.scale.setScalar(1.18);
        m.add(copy);
      }
    }
  },
};

export const STYLES: readonly Style[] = [pastel, toon, paper, clay, neon];
