import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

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
      </nav>
    </header>
    <div class="content"><router-outlet /></div>
  `,
})
export class App {}
