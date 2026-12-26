import { RoomRegistry } from '../core/registry';
import { testA } from './test-a';
import { testB } from './test-b';

/** New rooms are added here, one line each. The first one is the start room. */
export function createRoomRegistry(): RoomRegistry {
  return new RoomRegistry().register(testA).register(testB);
}
