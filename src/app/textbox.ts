/**
 * The text box of the handheld rooms: bottom of the 160×144 picture, double
 * frame, pixel font (Press Start 2P, OFL, see `fonts/OFL.txt`). A tap on it
 * closes it (the phone has no C key). Text goes in as plain text.
 */
export class Textbox {
  private readonly el = document.createElement('div');

  constructor(
    container: HTMLElement,
    private readonly onDismiss: () => void,
  ) {
    this.el.className = 'textbox';
    this.el.dataset['testid'] = 'textbox';
    this.el.setAttribute('role', 'status');
    this.el.hidden = true;
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.onDismiss();
    });
    container.append(this.el);
  }

  /** Shows the text, or hides the box with null. */
  set(text: string | null): void {
    if (text === null) {
      this.hide();
      return;
    }
    this.el.textContent = text;
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
    this.el.textContent = '';
  }

  /** Scale of the picture: one game pixel is `k` screen pixels. */
  layout(k: number): void {
    this.el.style.setProperty('--k', String(k));
  }

  dispose(): void {
    this.el.remove();
  }
}
