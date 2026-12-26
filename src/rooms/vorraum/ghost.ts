import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
} from 'three';

/** The ghost (white, pink cheeks, dark petrol eyes). It looks along local +z. */
export function createGhost(): Group {
  const white = new MeshBasicMaterial({ color: 0xffffff });
  const cheek = new MeshBasicMaterial({ color: 0xf5a3a3 });
  const eye = new MeshBasicMaterial({ color: 0x1f5c63 });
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
  return ghost;
}
