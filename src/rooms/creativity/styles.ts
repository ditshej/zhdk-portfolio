import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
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
  SphereGeometry,
  TubeGeometry,
} from 'three';
import { RADIUS } from './variants';

export type StyleKind = 'sphere' | 'item' | 'ghost';

/**
 * One look of the spiral room. The scene builds plain pastel meshes (Lambert, one
 * `userData.role` per mesh: sphere, path, dot, else item); `restyle` then swaps the
 * materials and adds what the look needs (outlines, shadows, glow). Logic is shared.
 */
export interface Style {
  id: string;
  /** Scene background colour; null keeps the page colour. */
  background: number | null;
  lights(): Group;
  restyle(root: Object3D, kind: StyleKind): void;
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

/** Cel look: hard light steps, dark outlines, few colours. */
const toon: Style = {
  id: 'toon',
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

/** Glasses on: dark room, the important things glow (no post-processing). */
const neon: Style = {
  id: 'neon',
  background: 0x0e0820,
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

export const TOON = toon;
export const NEON = neon;
