import {
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';

/**
 * Share of the colour that is always visible (emissive). With the park lights
 * a lit ghost still looks white and friendly; in a tree's shadow only this
 * share and the ambient light remain, so it turns visibly darker.
 */
const GLOW = 0.15;

const lit = (color: number) =>
  new MeshLambertMaterial({
    color,
    emissive: new Color(color).multiplyScalar(GLOW),
  });

/** The ghost (white, pink cheeks, dark petrol eyes). It looks along local +z. */
export function createGhost(): Group {
  const white = lit(0xffffff);
  const cheek = lit(0xf5a3a3);
  const eye = lit(0x1f5c63);
  const ghost = new Group();
  const body = new Mesh(new CylinderGeometry(0.36, 0.4, 0.6, 16), white);
  body.position.y = 0.3;
  const head = new Mesh(new SphereGeometry(0.36, 16, 12), white);
  head.position.y = 0.6;
  ghost.add(body, head);
  for (const s of [-1, 1]) {
    const e = new Mesh(new SphereGeometry(0.06, 8, 6), eye);
    e.position.set(0.14 * s, 0.68, 0.32);
    const c = new Mesh(new SphereGeometry(0.07, 8, 6), cheek);
    c.scale.set(1, 0.6, 0.3);
    c.position.set(0.24 * s, 0.56, 0.3);
    ghost.add(e, c);
  }
  // The ghost takes shadows (never throws them; its soft disc stays).
  ghost.traverse((o) => {
    if (o instanceof Mesh) o.receiveShadow = true;
  });
  return ghost;
}
