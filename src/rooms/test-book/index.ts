import type { RoomModule } from '../../core/room';
import { createPlaceholderRoom } from '../_shared/placeholder-room';

/** Test room for the book modal: E opens the book `shaman`, G opens it with the `leviathan` theme. */
export const testBook: RoomModule = {
  id: 'test-book',
  titleKey: 'room.test-book.title',
  create: () =>
    createPlaceholderRoom({
      floorColor: 0xe0d4f0,
      cubeColor: 0x2f6f7e,
      cubeAltColor: 0xf08a7c,
      book: 'shaman',
      storedRoute: true,
    }),
};
