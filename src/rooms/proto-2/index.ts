import type { RoomModule } from '../../core/room';
import {
  C,
  createProtoRoom,
  floorLamp,
  frame,
  plant,
  snacks,
  tv,
  lowboard,
  window,
} from '../_proto/kit';

/** 2 Corner sofa (L), TV on a lowboard, snack counter, medium size. */
export const proto2: RoomModule = {
  id: 'proto-2',
  titleKey: 'room.proto-2.title',
  create: () =>
    createProtoRoom({
      w: 10,
      d: 8,
      floor: [C.sand, C.cream],
      wallL: C.skyLight,
      wallR: C.sky,
      ambient: [0xffffff, 1.45],
      sun: [0xffffff, 1.1],
      start: { x: 1, z: 3 },
      build(k) {
        // L sofa in the right-hand corner area, facing the TV on the west wall.
        const sx = 1.2;
        k.flat(4.4, 3.4, sx, 0.2, C.petrolLight, 0.02);
        k.box([1, 0.35, 4.4], [sx + 1.6, 0, 0.2], C.coral, { solid: true });
        k.box([0.28, 0.55, 4.4], [sx + 2.0, 0.35, 0.2], C.coral);
        k.box([3.2, 0.35, 1], [sx + 0.3 - 0.2, 0, 2.3], C.coral, {
          solid: true,
        });
        k.box([3.2, 0.55, 0.28], [sx + 0.1, 0.35, 2.7], C.coral);
        k.box([0.7, 0.14, 3.6], [sx + 1.55, 0.35, 0.1], C.coralPale);
        k.box([2.3, 0.14, 0.7], [sx + 0.1, 0.35, 2.3], C.coralPale);
        k.cyl(0.55, 0.4, [sx - 0.5, 0, 0.2], C.wood, { solid: true });
        snacks(k, sx - 0.5, 0.4, 0.2);
        lowboard(k, -4.5, 0.2, 0.7, 3.6);
        tv(k, -4.62, 0.2, 'west', 2.2);
        // Snack counter along the right wall.
        k.box([3.6, 1.0, 0.8], [-0.8, 0, -3.5], C.white, { solid: true });
        k.box([3.8, 0.08, 0.95], [-0.8, 1.0, -3.5], C.wood);
        snacks(k, -1.8, 1.08, -3.5);
        snacks(k, -0.3, 1.08, -3.5);
        for (const x of [-2.4, -1.2, 0]) {
          k.cyl(0.25, 0.08, [x, 0.6, -2.6], C.petrol, { solid: true });
          k.cyl(0.04, 0.6, [x, 0, -2.6], C.petrolDark);
        }
        window(k, 3.3, 1.2, -3.96, 1.8, 1.2, 'x');
        frame(k, -3.4, 1.7, -3.96, 'x');
        floorLamp(k, 4.3, -3.2);
        plant(k, -4.2, 3.4);
        plant(k, -4.2, -3.5, 1.2);
      },
    }),
};
