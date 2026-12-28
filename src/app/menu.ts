import type { RoomRegistry } from '../core/registry';
import { LOCALES, type I18n, type Locale, type TranslationKey } from '../i18n';

export interface MenuOptions {
  root: HTMLElement;
  registry: RoomRegistry;
  i18n: I18n;
  getActiveRoomId: () => string | null;
  onSelectRoom: (id: string) => void;
  /** False when no WebGL canvas exists; the menu then shows a notice. */
  hasCanvas: boolean;
  getShadows: () => boolean;
  onShadows: (on: boolean) => void;
  /** Called when the menu opens, so other overlays can close. */
  onOpen?: () => void;
}

/** HTML overlay: room list and language switch. Keyboard operable, Escape closes it. */
export class Menu {
  private open = false;
  private readonly toggle = document.createElement('button');
  private readonly panel = document.createElement('div');
  private readonly title = document.createElement('p');
  private readonly hint = document.createElement('p');
  private readonly doorHint = document.createElement('p');
  private noticeKeys: readonly TranslationKey[] | null = null;
  private readonly notice = document.createElement('p');

  constructor(private readonly o: MenuOptions) {
    const bar = document.createElement('header');
    bar.className = 'hud';
    this.toggle.type = 'button';
    this.toggle.className = 'btn';
    this.toggle.dataset['testid'] = 'menu-button';
    this.toggle.setAttribute('aria-haspopup', 'dialog');
    this.toggle.setAttribute('aria-controls', 'menu-panel');
    this.toggle.addEventListener('click', () => this.setOpen(!this.open));
    this.title.className = 'room-title';
    this.title.dataset['testid'] = 'room-title';
    this.title.setAttribute('aria-live', 'polite');
    bar.append(this.toggle, this.title);

    this.hint.className = 'hint';
    this.doorHint.className = 'door-hint';
    this.doorHint.setAttribute('role', 'status');
    this.doorHint.dataset['testid'] = 'door-hint';
    this.doorHint.hidden = true;
    this.notice.className = 'notice';
    this.notice.setAttribute('role', 'status');
    this.notice.dataset['testid'] = 'no-webgl-notice';
    this.notice.hidden = o.hasCanvas;
    this.panel.id = 'menu-panel';
    this.panel.className = 'menu';
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.dataset['testid'] = 'menu-panel';
    this.panel.hidden = true;

    window.addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.setOpen(false);
      } else if (e.key === 'Tab') {
        this.trapTab(e);
      }
    });
    o.root.append(bar, this.hint, this.doorHint, this.notice, this.panel);
    o.i18n.subscribe(() => this.render());
    this.render();
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    if (open) this.o.onOpen?.();
    this.open = open;
    this.panel.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    if (open) this.panel.querySelector<HTMLElement>('button')?.focus();
    else {
      // Give focus back to the game surface, so Enter/Space act as "interact" again.
      const active = document.activeElement;
      if (active instanceof HTMLElement && this.o.root.contains(active)) {
        active.blur();
      }
    }
  }

  /** Keeps Tab inside the open dialog (aria-modal). */
  private trapTab(e: KeyboardEvent): void {
    const items = [...this.panel.querySelectorAll<HTMLElement>('button')];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (!this.panel.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /** Shows a short notice from the active room (e.g. at a door), or hides it. */
  setNotice(keys: readonly TranslationKey[] | null): void {
    this.noticeKeys = keys;
    this.renderNotice();
  }

  private renderNotice(): void {
    const keys = this.noticeKeys;
    this.doorHint.textContent = keys
      ? keys.map((k) => this.o.i18n.t(k)).join(' – ')
      : '';
    this.doorHint.hidden = !keys;
  }

  /** Re-renders all texts and the room list (language or active room changed). */
  render(): void {
    const { i18n, registry, getActiveRoomId } = this.o;
    const t = i18n.t.bind(i18n);
    const active = getActiveRoomId();

    this.toggle.textContent = t('menu.open');
    // Touch devices have no keyboard: show only the tap text.
    const room = active
      ? registry.list().find((m) => m.id === active)
      : undefined;
    this.hint.textContent = window.matchMedia('(pointer: coarse)').matches
      ? t(room?.hintTouchKey ?? 'hud.hintTouch')
      : t(room?.hintKey ?? (room?.pixelView ? 'hud.hintTalk' : 'hud.hint'));
    this.notice.textContent = t('notice.noWebgl');
    this.renderNotice();
    this.title.textContent = room ? t(room.titleKey) : '';
    document.title = room
      ? `${t(room.titleKey)} · ${t('app.title')}`
      : t('app.title');

    const rooms = registry.list().map((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (m.id === active ? ' active' : '');
      b.dataset['roomId'] = m.id;
      b.textContent = t(m.titleKey);
      if (m.id === active) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => {
        this.o.onSelectRoom(m.id);
        this.setOpen(false);
      });
      return b;
    });

    // A room can offer a way out (e.g. back to the entrance garden).
    const exitTo = room?.exitTo;
    const leave: HTMLElement[] = [];
    if (exitTo) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.dataset['testid'] = 'menu-exit';
      b.textContent = t(exitTo.labelKey);
      b.addEventListener('click', () => {
        this.o.onSelectRoom(exitTo.room);
        this.setOpen(false);
      });
      leave.push(b);
    }

    const langs = LOCALES.map((l: Locale) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (l === i18n.locale ? ' active' : '');
      b.dataset['locale'] = l;
      b.textContent = l.toUpperCase();
      b.setAttribute('aria-pressed', String(l === i18n.locale));
      b.addEventListener('click', () => i18n.setLocale(l));
      return b;
    });

    const shadowsOn = this.o.getShadows();
    const shadows = document.createElement('button');
    shadows.type = 'button';
    shadows.className = 'btn' + (shadowsOn ? ' active' : '');
    shadows.dataset['testid'] = 'shadows-switch';
    shadows.setAttribute('role', 'switch');
    shadows.setAttribute('aria-checked', String(shadowsOn));
    shadows.textContent = `${t('menu.shadows')}: ${t(shadowsOn ? 'menu.on' : 'menu.off')}`;
    shadows.addEventListener('click', () => {
      this.o.onShadows(!shadowsOn);
      this.render();
    });

    const had = this.panel.contains(document.activeElement);
    const focusedLocale = (document.activeElement as HTMLElement | null)
      ?.dataset['locale'];
    const focusedShadows =
      (document.activeElement as HTMLElement | null)?.dataset['testid'] ===
      'shadows-switch';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn close';
    close.textContent = t('menu.close');
    close.addEventListener('click', () => this.setOpen(false));

    this.panel.replaceChildren(
      heading(t('menu.rooms')),
      ...(leave.length > 0 ? [listOf(leave)] : []),
      listOf(rooms),
      heading(t('menu.language')),
      listOf(langs),
      listOf([shadows]),
      close,
    );
    this.toggle.setAttribute('aria-label', t('menu.open'));
    this.panel.setAttribute('aria-label', t('menu.open'));
    // Rebuilding the panel drops focus; put it back on the language button just used.
    if (had && focusedShadows) shadows.focus();
    if (had && focusedLocale) {
      this.panel
        .querySelector<HTMLElement>(`[data-locale="${focusedLocale}"]`)
        ?.focus();
    }
  }
}

function heading(text: string): HTMLElement {
  const h = document.createElement('h2');
  h.textContent = text;
  return h;
}

function listOf(items: HTMLElement[]): HTMLElement {
  const ul = document.createElement('ul');
  for (const item of items) {
    const li = document.createElement('li');
    li.append(item);
    ul.append(li);
  }
  return ul;
}
