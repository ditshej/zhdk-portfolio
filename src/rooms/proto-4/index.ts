import type { RoomModule } from '../../core/room';
import {
  C,
  createProtoRoom,
  floorLamp,
  plant,
  snacks,
  sofa,
  tv,
  lowboard,
} from '../_proto/kit';

/** 4 Open room: glass wall with a garden view, small kitchenette with snacks. */
export const proto4: RoomModule = {
  id: 'proto-4',
  titleKey: 'room.proto-4.title',
  create: () =>
    createProtoRoom({
      w: 11,
      d: 8,
      floor: [C.cream, C.sandLight],
      wallL: C.sky,
      wallR: C.skyPale,
      ambient: [0xffffff, 1.55],
      sun: [0xffffff, 1.2],
      start: { x: 2, z: 2.5 },
      build(k) {
        // Window wall (right, z = -d/2): three tall panes, garden behind.
        for (const x of [-3, 0, 3]) {
          k.box([2.6, 2.4, 0.1], [x, 0.2, -3.95], C.glass, { emissive: true });
          k.box([0.1, 2.5, 0.16], [x - 1.4, 0.2, -3.95], C.white);
        }
        k.box([9, 0.1, 0.16], [0, 2.55, -3.95], C.white);
        k.box([9, 0.1, 0.3], [0, 0.18, -3.9], C.white);
        // Garden outside.
        k.flat(13, 5, 0, -6.4, 0xbfe3cc, -0.01);
        for (const [x, z] of [
          [-4, -5.5],
          [-1.5, -6.5],
          [2.5, -5.2],
          [5, -6.3],
        ] as const) {
          k.cyl(0.12, 0.9, [x, 0, z], C.wood);
          k.ball(0.9, [x, 0.7, z], C.plant);
        }
        // Kitchenette on the left wall.
        k.box([0.8, 0.95, 3.6], [-5.0, 0, 0.8], C.white, { solid: true });
        k.box([0.95, 0.07, 3.8], [-5.0, 0.95, 0.8], C.wood);
        k.box([0.4, 0.04, 0.8], [-5.0, 1.02, 0.1], C.skyLight);
        k.cyl(0.18, 0.12, [-5.0, 1.02, 1.6], C.petrolDark);
        k.box([0.5, 1.1, 0.8], [-5.2, 1.4, -1.0], C.petrolLight, {
          solid: false,
        });
        snacks(k, -5.0, 1.02, 2.3);
        snacks(k, -5.0, 1.02, -0.6);
        k.box([0.45, 0.9, 1.3], [-5.25, 1.9, 2.0], C.wood);
        // Island with stools.
        k.box([2.4, 0.95, 0.9], [-2.4, 0, 0.8], C.coralLight, { solid: true });
        k.box([2.6, 0.07, 1.05], [-2.4, 0.95, 0.8], C.white);
        snacks(k, -2.4, 1.02, 0.8);
        for (const z of [-0.2, 0.8, 1.8]) {
          // stools sit on the open side towards +x
          k.cyl(0.22, 0.04, [-1.0, 0.62, z], C.petrol, { solid: true });
          k.cyl(0.04, 0.62, [-1.0, 0, z], C.petrolDark);
        }
        // Lounge corner with sofa towards the window.
        k.flat(3.8, 3, 2.2, 0.9, C.coral, 0.02);
        sofa(k, 2.2, 2.4, 3, C.petrol, 'south');
        lowboard(k, 2.2, -0.2, 2.6, 0.5, C.white);
        tv(k, 2.2, -0.2, 'north', 1.2, C.petrolDark);
        k.box([1.2, 0.3, 0.8], [2.2, 0, 1.0], C.wood, { solid: true });
        snacks(k, 2.2, 0.3, 1.0);
        plant(k, 5.0, -3.4, 1.5);
        plant(k, -4.9, -3.4, 1.3);
        plant(k, 5.0, 3.4);
        floorLamp(k, 4.4, 2.6, C.coralLight);
      },
    }),
};
