import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Curve,
  Group,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { SphereItem } from '../../core/sphere';
import type { Style, SurfaceFn } from './styles';
import { RADIUS, type Variant } from './variants';

const lambert = (color: number) => new MeshLambertMaterial({ color });
const UP = new Vector3(0, 1, 0);

const surfaces = new Map<string, SurfaceFn>();

/**
 * Height of the surface in a direction. A style may bump the sphere (clay); the bump
 * fades out near the path, so the ghost and the elements always stand on the radius.
 */
function surfaceOf(variant: Variant, style: Style): SurfaceFn {
  const known = surfaces.get(style.id);
  if (known) return known;
  const bump = style.bump;
  let fn: SurfaceFn = () => RADIUS;
  if (bump) {
    const path = Array.from({ length: 160 }, (_, i) =>
      variant.local((i / 159) * variant.shape.length),
    );
    fn = (d) => {
      let best = -1;
      for (const q of path) best = Math.max(best, q.dot(d));
      const angle = Math.acos(Math.min(1, best));
      const k = Math.min(1, Math.max(0, (angle - 0.12) / 0.3));
      return RADIUS + bump(d) * k * k * (3 - 2 * k);
    };
  }
  surfaces.set(style.id, fn);
  return fn;
}

/** Local frame at `s`: tangent (walking direction), radial (up) and side. */
export function frameAt(
  variant: Variant,
  s: number,
): { t: Vector3; p: Vector3; n: Vector3 } {
  const h = 1e-3;
  const p = variant.local(s);
  const t = variant.local(s + h).sub(variant.local(s - h));
  t.addScaledVector(p, -t.dot(p)).normalize();
  return { t, p, n: new Vector3().crossVectors(t, p) };
}

/** The turn of the sphere that brings the path point `s` under the ghost, walking toward `forward`. */
export function sphereRotation(
  variant: Variant,
  s: number,
  out = new Quaternion(),
): Quaternion {
  const { t, p, n } = frameAt(variant, s);
  const local = new Matrix4().makeBasis(t, p, n);
  const world = new Matrix4().makeBasis(
    variant.forward,
    UP,
    new Vector3().crossVectors(variant.forward, UP),
  );
  return out.setFromRotationMatrix(world.multiply(local.transpose()));
}

/** True when the sphere (around the origin) lies between the eye and the point. */
export function sphereHides(
  eye: Vector3,
  point: Vector3,
  radius: number,
): boolean {
  const length = eye.distanceTo(point);
  const d = point.clone().sub(eye).divideScalar(length);
  const b = eye.dot(d);
  const disc = b * b - (eye.lengthSq() - radius * radius);
  if (disc < 0) return false;
  const t = -b - Math.sqrt(disc);
  return t > 0 && t < length - 1e-3;
}

class PathCurve extends Curve<Vector3> {
  constructor(
    private readonly variant: Variant,
    private readonly surface: SurfaceFn,
  ) {
    super();
  }
  override getPoint(t: number, target = new Vector3()): Vector3 {
    target.copy(this.variant.local(t * this.variant.shape.length));
    return target.multiplyScalar(this.surface(target) + 0.02);
  }
}

/** Small deterministic random numbers, so the dots stay the same on every visit. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DOT_COLORS = [0xffc2b4, 0xffd59a, 0xdcecf8, 0x86c9a6];

/** The sphere with its dots and the path. Rotating this group turns the world under the ghost. */
export function buildSphere(variant: Variant, style: Style): Group {
  const group = new Group();
  const surface = surfaceOf(variant, style);
  const ball = new Mesh(new SphereGeometry(RADIUS, 56, 40), lambert(0x9cc8e8));
  ball.userData['role'] = 'sphere';
  group.add(ball);
  const tube = new Mesh(
    new TubeGeometry(
      new PathCurve(variant, surface),
      320,
      0.09,
      6,
      variant.shape.loop,
    ),
    lambert(0xf0e0c8),
  );
  tube.userData['role'] = 'path';
  group.add(tube);

  // Dots show the turning; they keep away from the path.
  const pathPoints = Array.from({ length: 160 }, (_, i) =>
    variant.local((i / 159) * variant.shape.length),
  );
  const random = seeded(7);
  const disc = new CircleGeometry(1, 14);
  let placed = 0;
  for (let tries = 0; placed < 46 && tries < 600; tries++) {
    const dir = new Vector3(
      random() * 2 - 1,
      random() * 2 - 1,
      random() * 2 - 1,
    );
    if (dir.lengthSq() > 1 || dir.lengthSq() < 0.05) continue;
    dir.normalize();
    const size = 0.16 + random() * 0.3;
    const clear = 0.14 + size / RADIUS;
    if (pathPoints.some((q) => q.angleTo(dir) < clear)) continue;
    const dot = new Mesh(
      disc,
      lambert(DOT_COLORS[placed % DOT_COLORS.length] ?? 0xffffff),
    );
    dot.userData['role'] = 'dot';
    dot.scale.setScalar(size);
    dot.position.copy(dir).multiplyScalar(surface(dir) + 0.012);
    dot.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir);
    group.add(dot);
    placed++;
  }
  style.restyle(group, 'sphere', { variant, surface });
  return group;
}

function itemShape(index: number): Group {
  const g = new Group();
  const base = new Mesh(
    new CylinderGeometry(0.42, 0.5, 0.18, 18),
    lambert(0xffc2b4),
  );
  base.position.y = 0.09;
  g.add(base);
  const add = (geo: BufferGeometry, color: number, y: number): Mesh => {
    const m = new Mesh(geo, lambert(color));
    m.position.y = y;
    g.add(m);
    return m;
  };
  switch (index) {
    case 1: // paint pot
      add(new CylinderGeometry(0.28, 0.24, 0.42, 16), 0xffd59a, 0.39);
      add(new CylinderGeometry(0.22, 0.22, 0.04, 16), 0xff9f8f, 0.6);
      break;
    case 2: // paper boat
      add(new ConeGeometry(0.34, 0.5, 4), 0xffffff, 0.45).rotation.y =
        Math.PI / 4;
      break;
    case 3: // lamp
      add(new CylinderGeometry(0.03, 0.03, 0.4, 8), 0x1f5c63, 0.38);
      add(new SphereGeometry(0.22, 14, 10), 0xffe2a0, 0.72);
      break;
    default: // wobbly tower
      add(new BoxGeometry(0.4, 0.22, 0.4), 0x86c9a6, 0.29);
      add(new BoxGeometry(0.3, 0.22, 0.3), 0xdcecf8, 0.51).rotation.y = 0.4;
      add(new OctahedronGeometry(0.17), 0xff9f8f, 0.78);
  }
  return g;
}

function doorShape(): Group {
  const g = new Group();
  const frame = new Mesh(new BoxGeometry(0.95, 1.4, 0.16), lambert(0xffffff));
  frame.position.y = 0.7;
  const door = new Mesh(new BoxGeometry(0.72, 1.22, 0.2), lambert(0x2e7d82));
  door.position.y = 0.62;
  const knob = new Mesh(new SphereGeometry(0.06, 10, 8), lambert(0xd8b24a));
  knob.position.set(0.22, 0.62, 0.13);
  g.add(frame, door, knob);
  return g;
}

export interface ItemNode {
  group: Group;
  /** Surface normal in the sphere's local frame (for the visibility test). */
  normal: Vector3;
}

/** The five elements, standing on the sphere at their path positions. They carry `userData.pick`. */
export function buildItems(
  variant: Variant,
  items: readonly SphereItem[],
  style: Style,
): ItemNode[] {
  const surface = surfaceOf(variant, style);
  return items.map((item, i) => {
    const { t, p, n } = frameAt(variant, item.s);
    const group = new Group();
    const shape = item.kind === 'door' ? doorShape() : itemShape(i);
    style.restyle(shape, 'item', { variant, surface });
    group.add(shape);
    const basis = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(t, p, n),
    );
    group.quaternion.copy(basis);
    group.position.copy(p).multiplyScalar(surface(p));
    group.userData['pick'] = `item:${i}`;
    group.userData['item'] = item.id;
    return { group, normal: p.clone() };
  });
}
