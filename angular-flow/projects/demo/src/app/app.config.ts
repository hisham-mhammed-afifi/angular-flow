import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { registerLayoutEngine } from '@heshorg/angular-flow/layout';

import { routes } from './app.routes';

// `autoLayout` loads an engine through the loader you register: the `import()` is yours, so only the engines you use
// end up in your bundle, each in its own lazy chunk.
registerLayoutEngine('dagre', () => import('@dagrejs/dagre'));
registerLayoutEngine('elk', () => import('elkjs/lib/elk.bundled.js'));

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes)],
};
