import {
  ConeGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';

const mat = (color: number) => new MeshLambertMaterial({ color });

/** A party hat for the ghost: coral cone, petrol stripes, a gold pompom. Sits on the head (top at y 0.96). */
export function createPartyHat(): Group {
  const hat = new Group();
  hat.userData['role'] = 'hat';
  const cone = new Mesh(new ConeGeometry(0.26, 0.55, 20), mat(0xff9f8f));
  cone.position.y = 0.28;
  hat.add(cone);
  for (const [y, r] of [
    [0.14, 0.2],
    [0.3, 0.14],
  ] as const) {
    const stripe = new Mesh(new TorusGeometry(r, 0.025, 6, 20), mat(0x2e7d82));
    stripe.rotation.x = Math.PI / 2;
    stripe.position.y = y;
    hat.add(stripe);
  }
  const pompom = new Mesh(new SphereGeometry(0.07, 10, 8), mat(0xd8b24a));
  pompom.position.y = 0.57;
  hat.add(pompom);
  // Tilted a little, on top of the head sphere (centre y 0.6, radius 0.36).
  hat.position.set(0, 0.9, 0.02);
  hat.rotation.z = -0.12;
  return hat;
}
