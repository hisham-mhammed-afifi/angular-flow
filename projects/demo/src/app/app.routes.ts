import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'chatbot' },
  { path: 'chatbot', loadComponent: () => import('./chatbot/chatbot-page').then((m) => m.ChatbotPage) },
  { path: 'basic', loadComponent: () => import('./basic/basic-page').then((m) => m.BasicPage) },
  { path: 'events', loadComponent: () => import('./events/events-page').then((m) => m.EventsPage) },
  { path: 'two-flows', loadComponent: () => import('./two-flows/two-flows-page').then((m) => m.TwoFlowsPage) },
];
