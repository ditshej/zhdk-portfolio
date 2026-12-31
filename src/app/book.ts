import '../read/blocks.css';
import type { Book } from '../core/book';
import { swipeDirection, turnPage } from '../core/bookturn';
import { pageUrl } from '../core/readpage';
import type { Locale } from '../i18n';
import type { TranslationKey } from '../i18n/types';

export interface BookOptions {
  books: readonly Book[];
  locale(): Locale;
  text(key: TranslationKey): string;
  setLocale(locale: Locale): void;
  onClose(): void;
}

/**
 * The book modal: a large page over the game, in every room. Pages come from the build
 * (`virtual:books`) and are the same HTML as on the reading website. The style comes from
 * `data-theme` and CSS variables (see `style.css`). Turn pages with arrows or A/D, the buttons or
 * a swipe; C/Escape, the X button or a tap next to the page close it.
 */
export class BookModal {
  private readonly el = document.createElement('div');
  private readonly panel = document.createElement('div');
  private readonly close = document.createElement('button');
  private readonly langs = new Map<Locale, HTMLButtonElement>();
  private readonly title = document.createElement('h2');
  private readonly body = document.createElement('article');
  private readonly back = document.createElement('button');
  private readonly next = document.createElement('button');
  private readonly count = document.createElement('span');
  private readonly website = document.createElement('a');
  private book: Book | null = null;
  private index = 0;
  private previousFocus: HTMLElement | null = null;
  private swipeStart: { x: number; y: number } | null = null;

  constructor(
    container: HTMLElement,
    private readonly options: BookOptions,
  ) {
    this.el.className = 'book';
    this.el.dataset['testid'] = 'book';
    this.el.hidden = true;
    this.panel.className = 'book-panel';
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');

    this.close.type = 'button';
    this.close.className = 'book-close';
    this.close.dataset['testid'] = 'book-close';
    this.close.textContent = 'X';
    this.close.addEventListener('click', () => this.options.onClose());
    this.title.className = 'book-title';
    this.title.dataset['testid'] = 'book-title';
    const head = document.createElement('header');
    head.className = 'book-head';
    const switcher = document.createElement('div');
    switcher.className = 'book-lang';
    for (const locale of ['en', 'de'] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'book-lang-btn';
      button.dataset['testid'] = `book-lang-${locale}`;
      button.textContent = locale.toUpperCase();
      button.lang = locale;
      button.addEventListener('click', () => this.options.setLocale(locale));
      this.langs.set(locale, button);
      switcher.append(button);
    }
    head.append(this.title, switcher, this.close);

    this.body.className = 'page book-body';
    this.body.dataset['testid'] = 'book-page';
    this.body.tabIndex = 0;

    for (const [button, id, delta] of [
      [this.back, 'back', -1],
      [this.next, 'next', 1],
    ] as const) {
      button.type = 'button';
      button.className = `book-btn book-${id}`;
      button.dataset['testid'] = `book-${id}`;
      button.addEventListener('click', () => this.turn(delta));
    }
    this.count.className = 'book-count';
    this.count.dataset['testid'] = 'book-count';
    this.website.className = 'book-btn book-website';
    this.website.dataset['testid'] = 'book-website';
    const foot = document.createElement('footer');
    foot.className = 'book-foot';
    foot.append(this.back, this.count, this.next, this.website);

    this.panel.append(head, this.body, foot);
    this.el.append(this.panel);
    container.append(this.el);

    this.el.addEventListener('pointerdown', (e) => {
      // Only a tap next to the page closes it, not one on the page.
      if (e.target === this.el) {
        e.stopPropagation();
        this.options.onClose();
      }
    });
    this.panel.addEventListener('pointerdown', (e) => {
      this.swipeStart = { x: e.clientX, y: e.clientY };
    });
    this.panel.addEventListener('pointerup', (e) => {
      const start = this.swipeStart;
      this.swipeStart = null;
      if (!start) return;
      const dir = swipeDirection(e.clientX - start.x, e.clientY - start.y);
      if (dir) this.turn(dir);
    });
    // A drag on an image would start a native drag and cancel the swipe.
    this.panel.addEventListener('dragstart', (e) => e.preventDefault());
    this.panel.addEventListener('pointercancel', () => {
      this.swipeStart = null;
    });
    window.addEventListener('keydown', this.onKeyDown, true);
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  /** Test hook value: `{ id, page, pages }` (page counts from 1), or null when closed. */
  state(): { id: string; page: number; pages: number } | null {
    if (this.el.hidden || !this.book) return null;
    return {
      id: this.book.id,
      page: this.index + 1,
      pages: this.book.pages.length,
    };
  }

  /** Opens the book on page 1. False when the book does not exist. */
  open(id: string, theme = 'default'): boolean {
    const book = this.options.books.find((b) => b.id === id);
    if (!book || book.pages.length === 0) return false;
    this.book = book;
    this.index = 0;
    this.el.dataset['theme'] = theme;
    this.render();
    if (this.el.hidden) {
      const active = document.activeElement;
      this.previousFocus = active instanceof HTMLElement ? active : null;
      this.el.hidden = false;
      this.close.focus({ preventScroll: true });
    }
    return true;
  }

  /** Redraws the open page, e.g. after a language change. */
  refresh(): void {
    if (this.isOpen) this.render();
  }

  hide(): void {
    if (this.el.hidden) return;
    const hadFocus = this.el.contains(document.activeElement);
    const back = this.previousFocus;
    this.previousFocus = null;
    this.el.hidden = true;
    this.book = null;
    this.swipeStart = null;
    if (!hadFocus) return;
    if (back && back.isConnected && !this.el.contains(back)) {
      back.focus({ preventScroll: true });
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.el.remove();
  }

  private turn(delta: number): void {
    const book = this.book;
    if (!book) return;
    const next = turnPage(this.index, delta, book.pages.length);
    if (next === this.index) return;
    this.index = next;
    this.render();
    this.body.scrollTop = 0;
  }

  private render(): void {
    const book = this.book;
    if (!book) return;
    const { text } = this.options;
    const locale = this.options.locale();
    const page = book.pages[this.index];
    if (!page) return;
    this.title.textContent = page.title[locale];
    // The HTML is made by our own build from the Markdown files (raw HTML in them is escaped).
    this.body.innerHTML = page.html[locale];
    this.body.setAttribute('lang', locale);
    this.close.setAttribute('aria-label', text('book.close'));
    for (const [code, button] of this.langs)
      button.setAttribute('aria-pressed', String(code === locale));
    this.panel.setAttribute('aria-label', page.title[locale]);
    this.back.textContent = text('book.back');
    this.next.textContent = text('book.next');
    this.back.disabled = this.index === 0;
    this.next.disabled = this.index === book.pages.length - 1;
    this.count.textContent = `${this.index + 1} / ${book.pages.length}`;
    this.count.setAttribute(
      'aria-label',
      `${text('book.page')} ${this.index + 1} / ${book.pages.length}`,
    );
    this.website.textContent = text('book.website');
    this.website.href = pageUrl(book.id, page.slug);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.el.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.turn(-1);
        return;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        this.turn(1);
        return;
      case 'KeyC':
      case 'Escape':
        e.preventDefault();
        this.options.onClose();
        return;
      case 'Tab': {
        // Focus trap: Tab cycles through the controls inside the book.
        const items = [
          ...this.langs.values(),
          this.close,
          this.body,
          this.back,
          this.next,
          this.website,
        ].filter((n) => !(n instanceof HTMLButtonElement && n.disabled));
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !this.panel.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (active === last || !this.panel.contains(active))
        ) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
    }
  };
}
