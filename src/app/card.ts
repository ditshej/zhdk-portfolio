import type { CardView } from '../core/room';

/**
 * The large card of a coloured spot, over the handheld picture: title, picture
 * placeholder, text, an optional link (new tab) and a close button. A tap next
 * to the card closes it too. Text goes in as plain text.
 */
export class Card {
  private readonly el = document.createElement('div');
  private readonly panel = document.createElement('div');
  private readonly title = document.createElement('h2');
  private readonly picture = document.createElement('div');
  private readonly text = document.createElement('p');
  private readonly link = document.createElement('a');
  private readonly close = document.createElement('button');

  constructor(
    container: HTMLElement,
    private readonly onClose: () => void,
  ) {
    this.el.className = 'card';
    this.el.dataset['testid'] = 'card';
    this.el.hidden = true;
    this.panel.className = 'card-panel';
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.title.className = 'card-title';
    this.title.dataset['testid'] = 'card-title';
    this.picture.className = 'card-picture';
    this.picture.setAttribute('aria-hidden', 'true');
    this.text.className = 'card-text';
    this.text.dataset['testid'] = 'card-text';
    this.link.className = 'card-link';
    this.link.dataset['testid'] = 'card-link';
    this.link.target = '_blank';
    this.link.rel = 'noopener';
    this.close.type = 'button';
    this.close.className = 'card-close';
    this.close.dataset['testid'] = 'card-close';
    this.close.textContent = 'X';
    this.close.addEventListener('click', () => this.onClose());
    this.el.addEventListener('pointerdown', (e) => {
      // Only a tap next to the card closes it, not one on the card.
      if (e.target === this.el) {
        e.stopPropagation();
        this.onClose();
      }
    });
    this.panel.append(
      this.close,
      this.title,
      this.picture,
      this.text,
      this.link,
    );
    this.el.append(this.panel);
    container.append(this.el);
  }

  /** Shows the card, or hides it with null. */
  set(card: CardView | null): void {
    if (card === null) {
      this.hide();
      return;
    }
    this.el.style.setProperty('--accent', card.color);
    this.title.textContent = card.title;
    this.text.textContent = card.text;
    this.close.setAttribute('aria-label', card.closeLabel);
    this.link.hidden = !card.link;
    if (card.link) {
      this.link.href = card.link.href;
      this.link.textContent = card.link.label;
    }
    const wasHidden = this.el.hidden;
    this.el.hidden = false;
    if (wasHidden) this.close.focus({ preventScroll: true });
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Scale of the picture: one game pixel is `k` screen pixels. */
  layout(k: number): void {
    this.el.style.setProperty('--k', String(k));
  }

  dispose(): void {
    this.el.remove();
  }
}
