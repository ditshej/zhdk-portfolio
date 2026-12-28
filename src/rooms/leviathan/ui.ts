import type { Action } from '../../core/actions';
import type { TranslationKey } from '../../i18n';

export interface LeviathanUi {
  /** Updates the labels after a language change. */
  relabel(): void;
  dispose(): void;
}

interface ButtonSpec {
  action: Action;
  glyph: string;
  label: TranslationKey;
  id: string;
}

const MOVE: readonly ButtonSpec[] = [
  {
    action: 'moveUp',
    glyph: '▲',
    label: 'leviathan.forward',
    id: 'lev-forward',
  },
  {
    action: 'moveDown',
    glyph: '▼',
    label: 'leviathan.backward',
    id: 'lev-backward',
  },
];
const TURN: readonly ButtonSpec[] = [
  {
    action: 'moveLeft',
    glyph: '↶',
    label: 'leviathan.turnLeft',
    id: 'lev-left',
  },
  {
    action: 'moveRight',
    glyph: '↷',
    label: 'leviathan.turnRight',
    id: 'lev-right',
  },
];
const INTERACT: ButtonSpec = {
  action: 'interact',
  glyph: '●',
  label: 'leviathan.interact',
  id: 'lev-interact',
};

/**
 * Five on-screen buttons of the room (shown by CSS on touch devices only). They feed the
 * shared actions through `hold`, exactly like the keys.
 */
export function createLeviathanUi(
  text: (key: TranslationKey) => string,
  hold: (action: Action, on: boolean) => void,
): LeviathanUi {
  const root = document.createElement('div');
  root.className = 'lev-pad';
  root.dataset['testid'] = 'lev-pad';

  const buttons: { el: HTMLButtonElement; label: TranslationKey }[] = [];
  const make = (spec: ButtonSpec): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn lev-btn';
    b.dataset['testid'] = spec.id;
    b.textContent = spec.glyph;
    const release = () => hold(spec.action, false);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      hold(spec.action, true);
    });
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    buttons.push({ el: b, label: spec.label });
    return b;
  };

  const turn = document.createElement('div');
  turn.className = 'lev-group lev-turn';
  turn.append(...TURN.map(make));
  const move = document.createElement('div');
  move.className = 'lev-group lev-move';
  move.append(...MOVE.map(make), make(INTERACT));
  root.append(turn, move);
  document.body.append(root);

  const relabel = () => {
    for (const { el, label } of buttons)
      el.setAttribute('aria-label', text(label));
  };
  relabel();

  return {
    relabel,
    dispose() {
      for (const spec of [...MOVE, ...TURN]) hold(spec.action, false);
      root.remove();
    },
  };
}
