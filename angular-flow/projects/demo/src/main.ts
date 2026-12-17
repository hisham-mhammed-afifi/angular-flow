import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));

// Dev only: `await axe.run()` in the console checks the page for accessibility problems.
if (isDevMode()) {
  void import('axe-core').then((m) => ((window as unknown as { axe: unknown }).axe = m.default));
}
