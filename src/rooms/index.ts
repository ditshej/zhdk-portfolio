import { RoomRegistry } from '../core/registry';
import { testA } from './test-a';
import { testB } from './test-b';
import { vorraum } from './vorraum';
import { vorraumA } from './vorraum-a';
import { vorraumB } from './vorraum-b';
import { vorraumC } from './vorraum-c';
import { vorraumD } from './vorraum-d';
import { vorraumE } from './vorraum-e';

/** New rooms are added here, one line each. The first one is the start room. */
export function createRoomRegistry(): RoomRegistry {
  const registry = new RoomRegistry().register(vorraum);
  // Test rooms exist only in dev and the e2e build, never for visitors.
  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
    registry.register(testA).register(testB);
  }
  // Prototype variants (not for merge): reachable in every build.
  registry
    .register(vorraumA)
    .register(vorraumB)
    .register(vorraumC)
    .register(vorraumD)
    .register(vorraumE);
  return registry;
}
