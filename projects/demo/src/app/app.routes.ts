import { Routes } from '@angular/router';

import { PAGES } from './examples/registry';

/** One lazy route per page in the registry. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'chatbot' },
  ...PAGES.map((entry) => ({ path: entry.path, title: entry.title, loadComponent: entry.load! })),
  { path: '**', redirectTo: 'chatbot' },
];
