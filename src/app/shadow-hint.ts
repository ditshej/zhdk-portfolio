import type { I18n } from '../i18n';

export interface ShadowHintOptions {
  root: HTMLElement;
  i18n: I18n;
  /** The visitor chose: the caller turns shadows on or off and stores it. */
  onChoice: (on: boolean) => void;
}

/** Small, non-blocking question at the start: turn shadows on? Shown at most once. */
export class ShadowHint {
  private readonly box = document.createElement('div');
  private readonly text = document.createElement('p');
  private readonly yes = document.createElement('button');
  private readonly no = document.createElement('button');
  private shown = false;

  constructor(private readonly o: ShadowHintOptions) {
    this.box.className = 'shadow-hint';
    this.box.dataset['testid'] = 'shadow-hint';
    this.box.setAttribute('role', 'group');
    this.box.hidden = true;
    for (const [b, id, on] of [
      [this.yes, 'shadow-hint-on', true],
      [this.no, 'shadow-hint-no', false],
    ] as const) {
      b.type = 'button';
      b.className = 'btn';
      b.dataset['testid'] = id;
      b.addEventListener('click', () => {
        this.hide();
        this.o.onChoice(on);
      });
    }
    this.yes.classList.add('active');
    const row = document.createElement('div');
    row.className = 'shadow-hint-buttons';
    row.append(this.yes, this.no);
    this.box.append(this.text, row);
    o.root.append(this.box);
    o.i18n.subscribe(() => this.render());
    this.render();
  }

  show(): void {
    this.shown = true;
    this.box.hidden = false;
  }

  /** Hides it for good (a choice was made here or in the menu). */
  hide(): void {
    this.shown = false;
    this.box.hidden = true;
  }

  get visible(): boolean {
    return this.shown;
  }

  private render(): void {
    const t = this.o.i18n.t.bind(this.o.i18n);
    this.text.textContent = t('shadowHint.text');
    this.yes.textContent = t('menu.on');
    this.no.textContent = t('shadowHint.no');
    this.box.setAttribute('aria-label', t('shadowHint.text'));
  }
}
