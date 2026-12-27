import type { Room } from '../core/room';
import type { I18n } from '../i18n';

export interface ProjectsOptions {
  root: HTMLElement;
  i18n: I18n;
  /** The active room; its `projects()` list fills the overlay. */
  getRoom: () => Room | null;
  /** The visitor picked an entry (e.g. `house:2`). */
  onPick: (pick: string) => void;
  /** Called when the overlay opens, so other overlays can close. */
  onOpen?: () => void;
}

/**
 * "Projects" button in the top bar and the list overlay behind it. Escape, a tap
 * outside the card or the close button close it. While it is open the game
 * ignores keys (see `isOpen`) and taps (the backdrop covers the canvas).
 */
export class ProjectsOverlay {
  private open = false;
  private readonly button = document.createElement('button');
  private readonly backdrop = document.createElement('div');
  private readonly card = document.createElement('div');

  constructor(private readonly o: ProjectsOptions) {
    this.button.type = 'button';
    this.button.className = 'btn projects-button';
    this.button.dataset['testid'] = 'projects-button';
    this.button.setAttribute('aria-haspopup', 'dialog');
    this.button.setAttribute('aria-controls', 'projects-panel');
    this.button.addEventListener('click', () => this.setOpen(!this.open));
    (o.root.querySelector('.hud') ?? o.root).append(this.button);

    this.backdrop.className = 'overlay';
    this.backdrop.dataset['testid'] = 'projects-overlay';
    this.backdrop.hidden = true;
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.setOpen(false);
    });
    this.card.id = 'projects-panel';
    this.card.className = 'overlay-card';
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-modal', 'true');
    this.card.dataset['testid'] = 'projects-panel';
    this.backdrop.append(this.card);
    o.root.append(this.backdrop);

    window.addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.setOpen(false);
      } else if (e.key === 'Tab') {
        this.trapTab(e);
      }
    });
    o.i18n.subscribe(() => this.render());
    this.render();
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    if (open === this.open) return;
    if (open) this.o.onOpen?.();
    this.open = open;
    this.backdrop.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
    if (open) {
      this.card.querySelector<HTMLElement>('button')?.focus();
    } else {
      // Focus goes back to the game surface, so Enter/Space act as "interact" again.
      const active = document.activeElement;
      if (active instanceof HTMLElement && this.o.root.contains(active)) {
        active.blur();
      }
    }
  }

  private trapTab(e: KeyboardEvent): void {
    const items = [...this.card.querySelectorAll<HTMLElement>('button')];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (!this.card.contains(active)) {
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

  /** Re-renders texts and entries (language or active room changed). */
  render(): void {
    const t = this.o.i18n.t.bind(this.o.i18n);
    const entries = this.o.getRoom()?.projects?.() ?? [];
    this.button.textContent = t('projects.open');
    this.button.hidden = entries.length === 0;
    if (entries.length === 0 && this.open) this.setOpen(false);

    const heading = document.createElement('h2');
    heading.textContent = t('projects.title');
    const list = document.createElement('ul');
    for (const entry of entries) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn project-entry';
      b.dataset['pick'] = entry.pick;
      b.textContent = t(entry.titleKey);
      b.addEventListener('click', () => {
        this.setOpen(false);
        this.o.onPick(entry.pick);
      });
      const li = document.createElement('li');
      li.append(b);
      list.append(li);
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn close';
    close.textContent = t('projects.close');
    close.addEventListener('click', () => this.setOpen(false));
    this.card.replaceChildren(heading, list, close);
    this.card.setAttribute('aria-label', t('projects.title'));
    if (this.open) this.card.querySelector<HTMLElement>('button')?.focus();
  }
}
