import type { RoomModule } from '../../core/room';
import { createGardenRoom, type GardenSpec } from '../_garden/kit';
import {
  garden1,
  garden2,
  garden3,
  garden4,
  garden5,
} from '../_garden/variants';

/** DIT-1068: throwaway prototypes, the living room standing in the Entrance park. */
const mod = (n: 1 | 2 | 3 | 4 | 5, spec: GardenSpec): RoomModule => ({
  id: `garden-${n}`,
  titleKey: `room.garden-${n}.title`,
  create: () => createGardenRoom(spec),
});

export const gardenRooms: RoomModule[] = [
  mod(1, garden1),
  mod(2, garden2),
  mod(3, garden3),
  mod(4, garden4),
  mod(5, garden5),
];
