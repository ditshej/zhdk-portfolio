import { RoomRegistry } from '../core/registry';
import { testA } from './test-a';
import { testB } from './test-b';
import { testBook } from './test-book';
import { entrance } from './entrance';
import { hubOptcg } from './hub-optcg';
import { creativity } from './creativity';
import { reset } from './reset';
import { mirrorGarden } from './mirror-garden';
import { leviathan } from './leviathan';

/** New rooms are added here, one line each. The first one is the start room. */
export function createRoomRegistry(): RoomRegistry {
  const registry = new RoomRegistry()
    .register(entrance)
    .register(hubOptcg)
    .register(creativity)
    .register(reset)
    .register(mirrorGarden)
    .register(leviathan);
  // Test rooms exist only in dev and the e2e build, never for visitors.
  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
    registry.register(testA).register(testB).register(testBook);
  }
  return registry;
}
