import { hashForRoom, placeFromHash, roomIdFromHash } from '../core/router';
import {
  loadShadows,
  saveShadows,
  shouldAskShadows,
  storedShadows,
} from '../core/shadows';
import { transitionKind } from '../core/transition';
import { createI18n } from '../i18n';
import { createRoomRegistry } from '../rooms';
import { Game } from './game';
import { bindKeyboard } from './input';
import { Menu } from './menu';
import { ProjectsOverlay } from './projects';
import { ShadowHint } from './shadow-hint';

declare global {
  interface Window {
    /** Test hook. Only present in dev and e2e builds. */
    __game?: {
      state(): Record<string, unknown>;
      locale(): string;
      project(x: number, z: number, y?: number): { x: number; y: number };
      teleport(x: number, z: number): void;
      setTimeScale(n: number): void;
      resetCameraStats(): void;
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
const coarse = window.matchMedia('(pointer: coarse)').matches;
game.setShadows(loadShadows(storage, coarse));
const shadowHint: ShadowHint = new ShadowHint({
  root: app,
  i18n,
  onChoice: (on) => {
    game.setShadows(on);
    saveShadows(storage, on);
    askShadows = false;
    menu.render();
  },
});
/** The question is still open; it is only shown in rooms with shadows (not in handheld rooms). */
let askShadows = shouldAskShadows(storedShadows(storage), coarse);
const menu: Menu = new Menu({
  root: app,
  registry,
  i18n,
  getActiveRoomId: () => game.currentRoom?.id ?? null,
  hasCanvas: game.canvas !== null,
  getShadows: () => game.shadows,
  onOpen: () => projects.setOpen(false),
  onShadows: (on) => {
    game.setShadows(on);
    saveShadows(storage, on);
    // A choice in the menu counts as a choice: the hint never comes back.
    askShadows = false;
    shadowHint.hide();
  },
  onSelectRoom: (id) => {
    // The hashchange handler does the actual switch, so the URL is the single source of truth.
    if (roomIdFromHash(window.location.hash) === id) return;
    window.location.hash = hashForRoom(id);
  },
});

const projects = new ProjectsOverlay({
  root: app,
  i18n,
  getRoom: () => game.activeRoom,
  onPick: (pick) => game.actions.setPick(pick),
  onOpen: () => {
    menu.setOpen(false);
    // Keys held while the overlay opens must not keep walking the ghost.
    game.actions.releaseAll();
  },
});

function syncRoomFromHash(): void {
  const previous = game.currentRoom?.id ?? null;
  const room = game.switchRoom(
    roomIdFromHash(window.location.hash),
    previous,
    placeFromHash(window.location.hash),
  );
  // Unknown ids are corrected in the URL without adding a history entry.
  if (roomIdFromHash(window.location.hash) !== room.id) {
    history.replaceState(null, '', hashForRoom(room.id));
  }
  if (askShadows && room.shadows !== false) shadowHint.show();
  else shadowHint.hide();
  menu.render();
  projects.render();
}

/** A hash change came in while a door zoom ran: the last one is applied after it. */
let pendingSync = false;

function onHashChange(): void {
  if (game.transition) {
    pendingSync = true;
    return;
  }
  const from = game.currentRoom?.id ?? null;
  const to = roomIdFromHash(window.location.hash);
  const kind = transitionKind(from, to);
  if (!kind || !from || !to) {
    syncRoomFromHash();
    return;
  }
  // The project room is the one of the pair that is not the garden.
  game.beginTransition(kind, kind === 'in' ? to : from, syncRoomFromHash);
}

game.onTransitionEnd = () => {
  if (!pendingSync) return;
  pendingSync = false;
  syncRoomFromHash();
};
window.addEventListener('hashchange', onHashChange);
game.onNotice = (keys) => menu.setNotice(keys);
game.onNavigate = (id) => {
  if (roomIdFromHash(window.location.hash) !== id)
    window.location.hash = hashForRoom(id);
};
bindKeyboard(
  game.actions,
  () => menu.isOpen || projects.isOpen || game.bookOpen,
);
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
    resetCameraStats: () => game.resetCameraStats(),
    setTimeScale: (n) => {
      game.timeScale = Math.max(0.1, Math.min(n, 50));
    },
  };
}
