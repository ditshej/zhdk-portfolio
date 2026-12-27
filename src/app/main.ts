import { hashForRoom, roomIdFromHash } from '../core/router';
import { loadShadows, saveShadows } from '../core/shadows';
import { createI18n } from '../i18n';
import { createRoomRegistry } from '../rooms';
import { Game } from './game';
import { bindKeyboard } from './input';
import { Menu } from './menu';

declare global {
  interface Window {
    /** Test hook. Only present in dev and e2e builds. */
    __game?: {
      state(): Record<string, unknown>;
      locale(): string;
      project(x: number, z: number, y?: number): { x: number; y: number };
      teleport(x: number, z: number): void;
      setTimeScale(n: number): void;
    };
  }
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const registry = createRoomRegistry();
const i18n = createI18n({
  storage: safeStorage(),
  languages: navigator.languages?.length
    ? navigator.languages
    : [navigator.language],
  onLocale: (locale) => {
    document.documentElement.lang = locale;
  },
});

const game = new Game(registry, app);
game.setI18n(i18n);
const storage = safeStorage();
game.setShadows(
  loadShadows(storage, window.matchMedia('(pointer: coarse)').matches),
);
const menu = new Menu({
  root: app,
  registry,
  i18n,
  getActiveRoomId: () => game.currentRoom?.id ?? null,
  hasCanvas: game.canvas !== null,
  getShadows: () => game.shadows,
  onShadows: (on) => {
    game.setShadows(on);
    saveShadows(storage, on);
  },
  onSelectRoom: (id) => {
    // The hashchange handler does the actual switch, so the URL is the single source of truth.
    if (roomIdFromHash(window.location.hash) === id) return;
    window.location.hash = hashForRoom(id);
  },
});

function syncRoomFromHash(): void {
  const room = game.switchRoom(roomIdFromHash(window.location.hash));
  // Unknown ids are corrected in the URL without adding a history entry.
  if (roomIdFromHash(window.location.hash) !== room.id) {
    history.replaceState(null, '', hashForRoom(room.id));
  }
  menu.render();
}

window.addEventListener('hashchange', syncRoomFromHash);
game.onNotice = (keys) => menu.setNotice(keys);
game.onNavigate = (id) => {
  window.location.hash = hashForRoom(id);
};
bindKeyboard(game.actions, () => menu.isOpen);
syncRoomFromHash();
game.start();

if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  window.__game = {
    state: () => game.debugState(),
    locale: () => i18n.locale,
    project: (x, z, y) => game.project(x, z, y),
    teleport: (x, z) => {
      game.activeRoom?.teleport?.({ x, z });
      game.actions.setTarget(null);
    },
    setTimeScale: (n) => {
      game.timeScale = Math.max(0.1, Math.min(n, 50));
    },
  };
}
