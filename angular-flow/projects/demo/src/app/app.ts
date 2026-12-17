import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { EXAMPLES, GROUPS, PAGES, SOURCE_BASE_URL } from './examples/registry';
import { ThemeService } from './theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar">
      <button type="button" class="topbar__menu" aria-label="Toggle the example list" [attr.aria-expanded]="navOpen()" (click)="navOpen.set(!navOpen())">☰</button>
      <span class="topbar__logo">@heshorg/angular-flow</span>
      <span class="topbar__sub">Examples</span>
      <div class="segmented topbar__theme" role="group" aria-label="Color mode">
        @for (m of theme.modes; track m) {
          <button type="button" [class.on]="theme.mode() === m" (click)="theme.mode.set(m)">{{ m }}</button>
        }
      </div>
    </header>
    <div class="shell">
      @if (navOpen()) {
      <nav class="sidebar" aria-label="Examples">
        @for (group of groups; track group.name) {
          <h2 class="sidebar__group">{{ group.name }}</h2>
          <ul>
            @for (entry of group.entries; track entry.title) {
              <li>
                @if (entry.load) {
                  <a [routerLink]="'/' + entry.path" routerLinkActive="active">{{ entry.title }}</a>
                } @else {
                  <a [routerLink]="'/' + entry.path" class="alias">
                    {{ entry.title }} <small>↗ {{ entry.inPage }}</small>
                  </a>
                }
              </li>
            }
          </ul>
        }
      </nav>
      }
      <div class="content">
        @if (current(); as entry) {
          <div class="example-header">
            <strong>{{ entry.title }}</strong>
            <span class="example-header__text">{{ entry.description }}</span>
            <span class="example-header__source">
              Source:
              @if (sourceBase) {
                <a [href]="sourceBase + entry.source" target="_blank" rel="noopener">{{ entry.source }}</a>
              } @else {
                <code>{{ entry.source }}</code>
              }
            </span>
          </div>
        }
        <div class="example-body"><router-outlet /></div>
      </div>
    </div>
  `,
})
export class App {
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  /** The list starts open on wide screens only: the chatbot builder needs the room. */
  protected readonly navOpen = signal((inject(DOCUMENT).defaultView?.innerWidth ?? 1280) >= 1200);
  protected readonly sourceBase = SOURCE_BASE_URL;
  protected readonly groups = GROUPS.map((name) => ({ name, entries: EXAMPLES.filter((e) => e.group === name) })).filter(
    (g) => g.entries.length,
  );

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  /** The page on screen, to show its description and source. */
  protected readonly current = computed(() => {
    const path = this.url().split(/[?#]/)[0].replace(/^\//, '');
    return PAGES.find((e) => e.path === path);
  });
}
