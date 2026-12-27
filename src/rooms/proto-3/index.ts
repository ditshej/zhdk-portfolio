import type { RoomModule } from '../../core/room';
import { C, createProtoRoom, plant, snacks } from '../_proto/kit';

/** 3 Lounge/loft: beanbags, projector screen, string lights, plants, warm light. */
export const proto3: RoomModule = {
  id: 'proto-3',
  titleKey: 'room.proto-3.title',
  create: () =>
    createProtoRoom({
      w: 10,
      d: 9,
      floor: [C.sand, C.sandLight],
      wallL: 0xf3d6c8,
      wallR: 0xffe2da,
      wallH: 3.2,
      ambient: [0xffe6cf, 1.35],
      sun: [0xffd9b0, 1.05],
      start: { x: 1.5, z: 3 },
      build(k) {
        // Screen on the right wall, projector hanging from a rail.
        k.box([4.2, 2.3, 0.08], [0, 0.6, -4.4], C.white, { emissive: true });
        k.box([3.9, 2.0, 0.04], [0, 0.75, -4.34], C.petrolLight, {
          emissive: true,
        });
        k.box([4.4, 0.12, 0.14], [0, 2.9, -4.4], C.petrolDark);
        k.box([0.6, 0.22, 0.5], [0, 2.45, 1.5], C.white);
        k.cyl(0.07, 0.08, [0, 2.4, 1.2], C.petrolDark);
        k.box([0.03, 0.5, 0.03], [0, 2.7, 1.5], C.petrolDark);
        // Big warm rug and low pallet table.
        k.flat(6, 4.2, 0, -0.2, C.coral, 0.02);
        k.flat(5.6, 3.8, 0, -0.2, C.coralPale, 0.03);
        k.box([1.6, 0.3, 1.1], [0, 0, -0.2], C.wood, { solid: true });
        snacks(k, -0.3, 0.3, -0.2);
        snacks(k, 0.4, 0.3, -0.3);
        // Beanbags.
        const bags: [number, number, number, number][] = [
          [-2.2, 1.0, 0.8, C.coral],
          [-0.6, 1.8, 0.7, C.petrol],
          [1.2, 1.7, 0.85, C.cat],
          [2.6, 0.7, 0.75, C.plant],
          [-2.5, -1.2, 0.7, C.sky],
        ];
        for (const [x, z, r, c] of bags)
          k.ball(r, [x, 0, z], c, { squash: 0.65, solid: true });
        // Plants in corners and along the left wall.
        plant(k, -4.4, -4, 1.6);
        plant(k, 4.4, -4, 1.3);
        plant(k, -4.4, 1.5, 1.1);
        plant(k, -4.4, 3, 0.9);
        plant(k, 4.4, 3.5, 1.5);
        // String lights along both walls (little glowing bulbs).
        for (let i = 0; i < 14; i++) {
          const t = i / 13;
          const sag = Math.sin(t * Math.PI) * 0.3;
          const warm = i % 2 ? C.cat : C.coralLight;
          k.ball(0.07, [-5 + t * 10 - 0.1, 2.9 - sag, -4.4], warm, {
            emissive: true,
          });
          k.ball(0.07, [-4.9, 2.9 - sag, -4.5 + t * 9], warm, {
            emissive: true,
          });
        }
        // Low shelf with a record player feel.
        k.box([0.5, 0.5, 2.4], [-4.75, 0, -1.8], C.wood, { solid: true });
        k.cyl(0.25, 0.04, [-4.75, 0.5, -1.8], C.petrolDark);
        k.box([0.45, 0.04, 0.45], [-4.75, 0.5, -0.9], C.coralLight);
      },
    }),
};
