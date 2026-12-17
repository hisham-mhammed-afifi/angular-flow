import { Routes } from '@angular/router';

import { PAGES } from './examples/registry';

/** One lazy route per page in the registry. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'chatbot' },
  ...PAGES.map((entry) => ({ path: entry.path, title: entry.title, loadComponent: entry.load! })),
  // Test-only: no sidebar link, not prerendered. Binds every input the e2e tests need (see e2e/README.md).
  { path: 'e2e/playground', title: 'E2E playground', loadComponent: () => import('./e2e/playground-page').then((m) => m.E2ePlaygroundPage) },
  { path: '**', redirectTo: 'chatbot' },
];
