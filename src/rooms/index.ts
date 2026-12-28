import { RoomRegistry } from '../core/registry';
import { testA } from './test-a';
import { testB } from './test-b';
import { entrance } from './entrance';
import { proto1 } from './proto-1';
import { proto2 } from './proto-2';
import { proto3 } from './proto-3';
import { proto4 } from './proto-4';
import { proto5 } from './proto-5';
import { gardenRooms } from './garden';
import { mirrorGarden } from './_mirror';

/** New rooms are added here, one line each. The first one is the start room. */
export function createRoomRegistry(): RoomRegistry {
  const registry = new RoomRegistry().register(entrance);
  // Test rooms exist only in dev and the e2e build, never for visitors.
  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
    registry.register(testA).register(testB);
    // DIT-1066: throwaway living room prototypes.
    registry
      .register(proto1)
      .register(proto2)
      .register(proto3)
      .register(proto4)
      .register(proto5);
    // DIT-1068: the living room standing in the park.
    for (const g of gardenRooms) registry.register(g);
    // DIT-1068: the mirror garden behind the jetty.
    registry.register(mirrorGarden);
  }
  return registry;
}
