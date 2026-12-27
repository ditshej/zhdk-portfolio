import type { RoomModule } from '../../core/room';
import { C, createProtoRoom, plant, tv } from '../_proto/kit';

/** 5 Minimal ditshej style: few flat pastel blocks, big TV as the centre, small. */
export const proto5: RoomModule = {
  id: 'proto-5',
  titleKey: 'room.proto-5.title',
  create: () =>
    createProtoRoom({
      w: 6.5,
      d: 5.5,
      floor: [C.cream, C.cream],
      wallL: C.skyLight,
      wallR: C.skyLight,
      wallH: 2.6,
      ambient: [0xffffff, 1.9],
      sun: [0xffffff, 0.7],
      start: { x: 1, z: 1.5 },
      build(k) {
        tv(k, 0, -2.6, 'north', 3.4, C.petrolDark);
        k.box([3.6, 0.35, 0.5], [0, 0, -2.45], C.coralLight, { solid: true });
        // One block sofa, one round rug, one small table, nothing else.
        k.cyl(1.9, 0.03, [0, 0, 0.3], C.coralPale);
        k.box([2.8, 0.55, 0.9], [0, 0, 1.9], C.coral, { solid: true });
        k.box([2.8, 0.55, 0.25], [0, 0.55, 2.2], C.coral);
        k.cyl(0.4, 0.35, [0, 0, 0.1], C.white, { solid: true });
        k.ball(0.12, [0, 0.35, 0.1], C.petrol);
        plant(k, -2.6, -2.1, 1.1);
        k.box([0.5, 0.5, 0.5], [2.6, 0, -2.1], C.petrol, { solid: true });
        k.ball(0.14, [2.6, 0.5, -2.1], C.cat);
      },
    }),
};
