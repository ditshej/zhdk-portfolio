import type { RoomModule } from '../../core/room';
import { createPlaceholderRoom } from '../_shared/placeholder-room';

export const testA: RoomModule = {
  id: 'test-a',
  titleKey: 'room.test-a.title',
  create: () =>
    createPlaceholderRoom({
      floorColor: 0x8fc5d6,
      cubeColor: 0xf08a7c,
      cubeAltColor: 0xffd27a,
    }),
};
