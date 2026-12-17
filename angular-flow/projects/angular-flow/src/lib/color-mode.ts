import { DestroyRef, PLATFORM_ID, inject, signal, type Signal } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';

import type { ColorMode } from './types';

export type ResolvedColorMode = 'light' | 'dark';

const QUERY = '(prefers-color-scheme: dark)';

/**
 * The class a color mode maps to. `system` follows `prefersDark`; `null` means the preference is unknown
 * (server, or no `matchMedia`), so no class is set and the CSS `color-scheme: light dark` decides.
 */
export function resolveColorMode(mode: ColorMode, prefersDark: boolean | null): ResolvedColorMode | null {
  if (mode !== 'system') return mode;
  if (prefersDark === null) return null;
  return prefersDark ? 'dark' : 'light';
}

/**
 * Tracks `prefers-color-scheme`. Nothing is listened to until `watch()` is called, so flows that use `light` or
 * `dark` never attach a listener. The listener is removed when the injection context is destroyed.
 * On the server (or without `matchMedia`) `prefersDark` stays `null`.
 */
export function injectSystemColorScheme(): { prefersDark: Signal<boolean | null>; watch: () => void } {
  const prefersDark = signal<boolean | null>(null);
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  const view = inject(DOCUMENT).defaultView;
  const destroyRef = inject(DestroyRef);
  let started = false;

  const watch = () => {
    if (started || !isBrowser || !view || typeof view.matchMedia !== 'function') return;
    started = true;
    const query = view.matchMedia(QUERY);
    prefersDark.set(query.matches);
    const onChange = (event: MediaQueryListEvent) => prefersDark.set(event.matches);
    query.addEventListener('change', onChange);
    destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
  };

  return { prefersDark: prefersDark.asReadonly(), watch };
}
