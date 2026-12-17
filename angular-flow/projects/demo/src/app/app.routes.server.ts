import { RenderMode, ServerRoute } from '@angular/ssr';

/** Only the pages the SSR smoke test checks are prerendered; every other route stays client-side. */
export const serverRoutes: ServerRoute[] = [
  { path: 'basic', renderMode: RenderMode.Prerender },
  { path: 'chatbot', renderMode: RenderMode.Prerender },
  { path: 'components', renderMode: RenderMode.Prerender },
  { path: 'theming', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
