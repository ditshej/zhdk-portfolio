import type { RoomModule } from '../../core/room';
import {
  C,
  createProtoRoom,
  floorLamp,
  frame,
  plant,
  shelf,
  snacks,
  sofa,
  tv,
  lowboard,
  window,
} from '../_proto/kit';

/** 1 Classic: sofa facing the TV on the back wall, rug, coffee table with snacks. */
export const proto1: RoomModule = {
  id: 'proto-1',
  titleKey: 'room.proto-1.title',
  create: () =>
    createProtoRoom({
      w: 9,
      d: 7,
      floor: [C.cream, C.sand],
      wallL: C.sky,
      wallR: C.skyLight,
      ambient: [0xffffff, 1.5],
      sun: [0xfff4e6, 1.1],
      start: { x: 2.5, z: 2.5 },
      build(k) {
        k.flat(4.6, 3.2, 0, 0.4, C.coral, 0.02);
        k.flat(4.2, 2.8, 0, 0.4, C.coralLight, 0.03);
        lowboard(k, 0, -3.1, 3, 0.7);
        tv(k, 0, -3.1, 'north', 1.9);
        sofa(k, 0, 2.2, 3.2, C.petrol, 'north');
        k.box([1.5, 0.4, 0.8], [0, 0, 0.5], C.wood, { solid: true });
        k.box([1.6, 0.06, 0.9], [0, 0.4, 0.5], C.white);
        snacks(k, -0.2, 0.46, 0.5);
        shelf(k, -4.1, -1.2, 2.2, 1.9, 'z');
        floorLamp(k, 3.3, 2.4);
        floorLamp(k, -3.3, 2.5, C.cat);
        plant(k, 3.8, -2.8);
        plant(k, -3.8, 3);
        window(k, 3.2, 1.2, -3.46, 1.6, 1.2, 'x');
        frame(k, -3.3, 1.6, -3.46, 'x');
        frame(k, -4.46, 1.6, 1.8, 'z', C.skyPale);
      },
    }),
};
