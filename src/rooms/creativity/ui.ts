import type { Action } from '../../core/actions';
import type { TranslationKey } from '../../i18n';

export interface SphereUi {
  openPanel(titleKey: TranslationKey, textKey: TranslationKey): void;
  closePanel(): void;
  readonly panelOpen: boolean;
  /** Shows the glasses button as on or off. */
  setGlasses(on: boolean): void;
  /** Updates the texts after a language change. */
  relabel(): void;
  dispose(): void;
}

/**
 * HTML overlay of the sphere room: two walk buttons below the ghost and the
 * placeholder panel. Buttons feed the shared actions (`hold`), not keys.
 */
export function createSphereUi(
  text: (key: TranslationKey) => string,
  hold: (action: Action, on: boolean) => void,
  onClosed: () => void,
  onGlasses: () => void,
): SphereUi {
  const root = document.createElement('div');
  root.className = 'sphere-ui';

  const bar = document.createElement('div');
  bar.className = 'sphere-walk';
  const mk = (
    action: Action,
    glyph: string,
    label: TranslationKey,
    id: string,
  ) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sphere-btn';
    b.dataset['testid'] = id;
    b.textContent = glyph;
    const release = () => hold(action, false);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      hold(action, true);
    });
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return { b, label };
  };
  const left = mk('moveLeft', '◀', 'creativity.walkLeft', 'walk-left');
  const right = mk('moveRight', '▶', 'creativity.walkRight', 'walk-right');
  bar.append(left.b, right.b);

  const panel = document.createElement('div');
  panel.className = 'sphere-panel';
  panel.setAttribute('role', 'dialog');
  panel.dataset['testid'] = 'item-panel';
  panel.hidden = true;
  const title = document.createElement('h2');
  title.dataset['testid'] = 'item-panel-title';
  const body = document.createElement('p');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn';
  close.dataset['testid'] = 'item-panel-close';
  panel.append(title, body, close);
  const glasses = document.createElement('button');
  glasses.type = 'button';
  glasses.className = 'btn sphere-glasses';
  glasses.dataset['testid'] = 'glasses-toggle';
  glasses.textContent = '👓';
  glasses.addEventListener('click', onGlasses);
  root.append(bar, glasses, panel);
  document.body.append(root);

  let keys: { title: TranslationKey; text: TranslationKey } | null = null;
  const relabel = () => {
    left.b.setAttribute('aria-label', text(left.label));
    right.b.setAttribute('aria-label', text(right.label));
    glasses.setAttribute('aria-label', text('creativity.glasses'));
    close.textContent = text('creativity.close');
    if (keys) {
      title.textContent = text(keys.title);
      body.textContent = text(keys.text);
    }
  };
  let previousFocus: HTMLElement | null = null;
  const closePanel = () => {
    if (panel.hidden) return;
    const hadFocus = panel.contains(document.activeElement);
    const back = previousFocus;
    previousFocus = null;
    panel.hidden = true;
    keys = null;
    if (hadFocus) {
      if (back?.isConnected && !panel.contains(back))
        back.focus({ preventScroll: true });
      else if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
    }
    onClosed();
  };
  close.addEventListener('click', closePanel);
  relabel();

  return {
    openPanel(titleKey, textKey) {
      keys = { title: titleKey, text: textKey };
      relabel();
      if (panel.hidden) {
        const active = document.activeElement;
        previousFocus = active instanceof HTMLElement ? active : null;
      }
      panel.hidden = false;
      close.focus({ preventScroll: true });
    },
    closePanel,
    get panelOpen() {
      return !panel.hidden;
    },
    setGlasses(on) {
      glasses.setAttribute('aria-pressed', String(on));
    },
    relabel,
    dispose() {
      hold('moveLeft', false);
      hold('moveRight', false);
      root.remove();
    },
  };
}
