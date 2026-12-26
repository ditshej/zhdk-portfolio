import type { RoomModule } from '../../core/room';
import { createPlaceholderRoom } from '../_shared/placeholder-room';

export const testB: RoomModule = {
  id: 'test-b',
  titleKey: 'room.test-b.title',
  create: () =>
    createPlaceholderRoom({
      floorColor: 0xb7d9a8,
      cubeColor: 0x2f6f7e,
      cubeAltColor: 0xf08a7c,
    }),
};
