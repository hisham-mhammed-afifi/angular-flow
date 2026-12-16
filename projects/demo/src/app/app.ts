import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { ThemeService } from './theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar">
      <span class="topbar__logo">@hesh/angular-flow</span>
      <nav>
        <a routerLink="/chatbot" routerLinkActive="active">Chatbot builder</a>
        <a routerLink="/basic" routerLinkActive="active">Basic</a>
        <a routerLink="/components" routerLinkActive="active">Components</a>
        <a routerLink="/events" routerLinkActive="active">Events</a>
        <a routerLink="/hooks" routerLinkActive="active">Hooks</a>
        <a routerLink="/sub-flows" routerLinkActive="active">Sub-flows</a>
        <a routerLink="/two-flows" routerLinkActive="active">Two flows</a>
        <a routerLink="/stress" routerLinkActive="active">Stress</a>
        <a routerLink="/theming" routerLinkActive="active">Theming</a>
      </nav>
      <div class="segmented topbar__theme" role="group" aria-label="Color mode">
        @for (m of theme.modes; track m) {
          <button type="button" [class.on]="theme.mode() === m" (click)="theme.mode.set(m)">{{ m }}</button>
        }
      </div>
    </header>
    <div class="content"><router-outlet /></div>
  `,
})
export class App {
  protected readonly theme = inject(ThemeService);
}
