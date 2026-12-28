import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';
import { COLORS } from './palette';

const mat = (color: number) => new MeshLambertMaterial({ color });

/** A captain's hat for the ghost: navy crown, white band, gold badge, a short peak. Top of the head is at y 0.96. */
export function createCaptainHat(): Group {
  const hat = new Group();
  hat.userData['role'] = 'hat';
  const crown = new Mesh(
    new CylinderGeometry(0.3, 0.34, 0.24, 20),
    mat(COLORS.hat),
  );
  crown.position.y = 0.12;
  const band = new Mesh(
    new CylinderGeometry(0.345, 0.345, 0.07, 20),
    mat(0xffffff),
  );
  band.position.y = 0.04;
  const top = new Mesh(
    new CylinderGeometry(0.36, 0.3, 0.05, 20),
    mat(0xffffff),
  );
  top.position.y = 0.26;
  const peak = new Mesh(new BoxGeometry(0.4, 0.03, 0.2), mat(COLORS.rim));
  peak.position.set(0, 0.03, 0.36);
  const badge = new Mesh(new SphereGeometry(0.06, 10, 8), mat(0xd8b24a));
  badge.position.set(0, 0.14, 0.34);
  badge.scale.set(1, 1, 0.4);
  hat.add(crown, band, top, peak, badge);
  hat.position.set(0, 0.88, 0);
  hat.rotation.x = -0.1;
  return hat;
}
