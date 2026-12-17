import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output, viewChild } from '@angular/core';

export interface MenuItem {
  label: string;
  action: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export interface ContextMenuState {
  /** Screen position (clientX / clientY of the right click). */
  x: number;
  y: number;
  items: MenuItem[];
}

/**
 * A small context menu, shared by the examples and the chatbot builder. The page keeps a `ContextMenuState | null`
 * signal, sets it in `(nodeContextMenu)`, `(edgeContextMenu)` or `(paneContextMenu)` and clears it on `(closed)`.
 */
@Component({
  selector: 'app-context-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (menu(); as m) {
      <div
        #panel
        class="ctx-menu"
        role="menu"
        aria-label="Context menu"
        [style.left.px]="m.x"
        [style.top.px]="m.y"
        (keydown)="onKeyDown($event)"
        (contextmenu)="$event.preventDefault()"
      >
        @for (item of m.items; track item.label) {
          <button
            type="button"
            role="menuitem"
            [class.danger]="item.danger"
            [disabled]="item.disabled"
            (click)="run(item)"
          >
            {{ item.label }}
          </button>
        }
      </div>
    }
  `,
  host: {
    '(document:pointerdown)': 'onOutside($event)',
    '(document:keydown.escape)': 'closed.emit()',
    '(window:blur)': 'closed.emit()',
    '(window:resize)': 'closed.emit()',
  },
})
export class ContextMenu {
  readonly menu = input<ContextMenuState | null>(null);
  readonly closed = output<void>();
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    effect(() => {
      const panel = this.panel()?.nativeElement;
      const m = this.menu();
      if (!panel || !m) return;
      // keep the menu on screen, then move the focus into it
      const rect = panel.getBoundingClientRect();
      panel.style.left = `${Math.max(4, Math.min(m.x, window.innerWidth - rect.width - 4))}px`;
      panel.style.top = `${Math.max(4, Math.min(m.y, window.innerHeight - rect.height - 4))}px`;
      panel.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    });
  }

  run(item: MenuItem): void {
    this.closed.emit();
    item.action();
  }

  onOutside(event: Event): void {
    if (this.menu() && !this.host.nativeElement.contains(event.target as Node)) this.closed.emit();
  }

  onKeyDown(event: KeyboardEvent): void {
    const buttons = [...(this.panel()?.nativeElement.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') buttons[(index + 1) % buttons.length]?.focus();
    else if (event.key === 'ArrowUp') buttons[(index - 1 + buttons.length) % buttons.length]?.focus();
    else return;
    event.preventDefault();
  }
}
