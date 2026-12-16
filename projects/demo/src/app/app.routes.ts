import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'chatbot' },
  { path: 'chatbot', loadComponent: () => import('./chatbot/chatbot-page').then((m) => m.ChatbotPage) },
  { path: 'basic', loadComponent: () => import('./basic/basic-page').then((m) => m.BasicPage) },
  { path: 'components', loadComponent: () => import('./components/components-page').then((m) => m.ComponentsPage) },
  { path: 'events', loadComponent: () => import('./events/events-page').then((m) => m.EventsPage) },
  { path: 'hooks', loadComponent: () => import('./hooks/hooks-page').then((m) => m.HooksPage) },
  { path: 'sub-flows', loadComponent: () => import('./sub-flows/sub-flows-page').then((m) => m.SubFlowsPage) },
  { path: 'stress', loadComponent: () => import('./stress/stress-page').then((m) => m.StressPage) },
  { path: 'theming', loadComponent: () => import('./theming/theming-page').then((m) => m.ThemingPage) },
  { path: 'two-flows', loadComponent: () => import('./two-flows/two-flows-page').then((m) => m.TwoFlowsPage) },
];
