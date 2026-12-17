import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';
import type { ColorMode } from '@heshorg/angular-flow';

const KEY = 'demo-color-mode';
const MODES: ColorMode[] = ['light', 'dark', 'system'];

/** The demo's color mode, shared by the top bar, every flow and the page chrome (`html.demo-dark`). */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly modes = MODES;
  readonly mode = signal<ColorMode>(this.initial());
  /** Whether the page is dark right now (`system` resolved from the OS). */
  readonly dark = signal(false);

  constructor() {
    const query = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    const resolve = () => this.dark.set(this.mode() === 'dark' || (this.mode() === 'system' && !!query?.matches));
    query?.addEventListener('change', resolve);
    effect(() => {
      const mode = this.mode();
      this.document.defaultView?.localStorage?.setItem(KEY, mode);
      resolve();
    });
    effect(() => {
      const root = this.document.documentElement;
      root.classList.toggle('demo-dark', this.dark());
      root.style.colorScheme = this.dark() ? 'dark' : 'light';
    });
  }

  toggle(): void {
    this.mode.set(this.dark() ? 'light' : 'dark');
  }

  private initial(): ColorMode {
    const stored = this.document.defaultView?.localStorage?.getItem(KEY) as ColorMode | null;
    return stored && MODES.includes(stored) ? stored : 'light';
  }
}
