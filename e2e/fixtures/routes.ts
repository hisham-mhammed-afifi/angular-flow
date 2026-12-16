/**
 * The demo's routes, one per `PAGES` entry of `projects/demo/src/app/examples/registry.ts`.
 * The sidebar crawl (`smoke.spec.ts`) fails when this list and the registry drift apart.
 */
export interface DemoRoute {
  path: string;
  /** The header title the page shows. */
  title: string;
}

export const ROUTES: DemoRoute[] = [
  { path: 'chatbot', title: 'Chatbot builder' },
  { path: 'basic', title: 'Basic' },
  { path: 'components', title: 'Components' },
  { path: 'events', title: 'Events' },
  { path: 'hooks', title: 'Hooks' },
  { path: 'two-flows', title: 'Two flows' },
  { path: 'theming', title: 'Theming' },
  { path: 'stress', title: 'Stress test' },
  { path: 'nodes/delete-middle-node', title: '★ Delete middle node' },
  { path: 'nodes/update-node', title: '★ Update node' },
  { path: 'nodes/drag-handle', title: 'Drag handle' },
  { path: 'nodes/intersections', title: 'Intersections' },
  { path: 'edges/edge-label-buttons', title: '★ Edge label renderer' },
  { path: 'edges/animating-edges', title: 'Animating edges' },
  { path: 'edges/floating-edges', title: 'Floating edges' },
  { path: 'edges/markers', title: 'Markers' },
  { path: 'interaction/prevent-cycles', title: '★ Prevent cycles' },
  { path: 'interaction/undo-redo', title: '★ Undo / redo' },
  { path: 'interaction/copy-paste', title: '★ Copy / paste' },
  { path: 'interaction/context-menu', title: '★ Context menu' },
  { path: 'interaction/computing-flows', title: 'Computing flows' },
  { path: 'interaction/contextual-zoom', title: 'Contextual zoom' },
  { path: 'interaction/helper-lines', title: 'Helper lines' },
  { path: 'interaction/touch-device', title: 'Touch device' },
  { path: 'sub-flows', title: 'Sub-flows page' },
  { path: 'layout/dagre', title: '★ Dagre auto-layout' },
  { path: 'layout/elk', title: 'ELK, multiple handles' },
  { path: 'layout/expand-collapse', title: 'Expand / collapse' },
  { path: 'misc/download-image', title: 'Download image' },
];

/** Routes that `app.routes.server.ts` prerenders (the `ssr` project). */
export const PRERENDERED = ['basic', 'chatbot', 'components', 'theming'];

/** The routes the zone.js build is smoke-tested on (the `@parity` subset of SM1). */
export const PARITY_ROUTES = ['basic', 'chatbot', 'events', 'sub-flows', 'interaction/undo-redo', 'layout/dagre'];
