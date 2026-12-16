import { provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// The same app on zone.js, to prove the library also works outside zoneless mode. Built by `ng build demo -c zone`
// (which adds the `zone.js` polyfill) and exercised by the Playwright `zone` project.
bootstrapApplication(App, {
  ...appConfig,
  providers: [provideZoneChangeDetection({ eventCoalescing: true }), ...appConfig.providers],
}).catch((err) => console.error(err));
