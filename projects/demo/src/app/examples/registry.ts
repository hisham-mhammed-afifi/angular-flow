import type { Type } from '@angular/core';

/** Where the source links point. Empty until the repository is public: the header then shows the path as text. */
export const SOURCE_BASE_URL = '';

export type ExampleGroup = 'Showcase' | 'Guides' | 'Nodes' | 'Edges' | 'Interaction' | 'Grouping' | 'Layout' | 'Misc';

export const GROUPS: ExampleGroup[] = ['Showcase', 'Guides', 'Nodes', 'Edges', 'Interaction', 'Grouping', 'Layout', 'Misc'];

export interface ExampleEntry {
  group: ExampleGroup;
  title: string;
  description: string;
  /** Route path without the leading slash. */
  path: string;
  /** Repo-relative path of the source file. */
  source: string;
  /** Lazy loader of the page. Entries without one are aliases: they link to a page another entry owns. */
  load?: () => Promise<Type<unknown>>;
  /** For an alias: the name of the page that already shows the example. */
  inPage?: string;
}

const APP = 'projects/demo/src/app';

/** An example page under `examples/<group>/<slug>.ts`. */
const ex = (
  group: ExampleGroup,
  slug: string,
  title: string,
  description: string,
  load: () => Promise<Type<unknown>>,
): ExampleEntry => ({
  group,
  title,
  description,
  path: `${group.toLowerCase()}/${slug}`,
  source: `${APP}/examples/${group.toLowerCase()}/${slug}.ts`,
  load,
});

const alias = (
  group: ExampleGroup,
  title: string,
  description: string,
  path: string,
  source: string,
  inPage: string,
): ExampleEntry => ({ group, title, description, path, source: `${APP}/${source}`, inPage });

const page = (
  group: ExampleGroup,
  path: string,
  title: string,
  description: string,
  source: string,
  load: () => Promise<Type<unknown>>,
): ExampleEntry => ({ group, title, description, path, source: `${APP}/${source}`, load });

export const EXAMPLES: ExampleEntry[] = [
  // ---- the existing pages ----
  page('Showcase', 'chatbot', 'Chatbot builder', 'A chatbot editor: palette, inspector, sub-dialogs, undo/redo, copy/paste, context menus, auto-layout, save and restore.', 'chatbot/chatbot-page.ts', () => import('./../chatbot/chatbot-page').then((m) => m.ChatbotPage)),
  page('Guides', 'basic', 'Basic', 'The quick start: nodes, edges, background, controls and minimap.', 'basic/basic-page.ts', () => import('./../basic/basic-page').then((m) => m.BasicPage)),
  page('Guides', 'components', 'Components', 'Resizer, toolbars, custom edges, panels, viewport portal and the other building blocks.', 'components/components-page.ts', () => import('./../components/components-page').then((m) => m.ComponentsPage)),
  page('Guides', 'events', 'Events', 'Every event the flow emits, logged as it happens, including connection events.', 'events/events-page.ts', () => import('./../events/events-page').then((m) => m.EventsPage)),
  page('Guides', 'hooks', 'Hooks', 'The signal helpers (`injectNodes`, `injectViewport`, …) and the FlowService.', 'hooks/hooks-page.ts', () => import('./../hooks/hooks-page').then((m) => m.HooksPage)),
  page('Guides', 'two-flows', 'Two flows', 'Two independent flows on one page.', 'two-flows/two-flows-page.ts', () => import('./../two-flows/two-flows-page').then((m) => m.TwoFlowsPage)),
  page('Guides', 'theming', 'Theming', 'Color mode, CSS variables, Tailwind-style classes and a custom dark theme.', 'theming/theming-page.ts', () => import('./../theming/theming-page').then((m) => m.ThemingPage)),
  page('Guides', 'stress', 'Stress test', '500 to 2,000 nodes with a live frame rate and a scripted drag and pan run.', 'stress/stress-page.ts', () => import('./../stress/stress-page').then((m) => m.StressPage)),

  // ---- Nodes ----
  ex('Nodes', 'delete-middle-node', '★ Delete middle node', 'Deleting a node in a chain joins its neighbours, so the chain stays connected.', () => import('./nodes/delete-middle-node').then((m) => m.DeleteMiddleNodeExample)),
  ex('Nodes', 'update-node', '★ Update node', 'Change a node’s label, color and visibility with FlowService.updateNode and updateNodeData.', () => import('./nodes/update-node').then((m) => m.UpdateNodeExample)),
  alias('Nodes', '★ Add node on edge drop', 'Drag a new link from a handle onto the empty canvas to create a block there.', 'chatbot', 'chatbot/chatbot-page.ts', 'Chatbot builder'),
  alias('Nodes', 'Connection limit', 'A handle that accepts at most one connection, using injectNodeConnections.', 'events', 'events/events-page.ts', 'Events'),
  ex('Nodes', 'drag-handle', 'Drag handle', 'Only a part of the node starts a drag (node.dragHandle).', () => import('./nodes/drag-handle').then((m) => m.DragHandleExample)),
  ex('Nodes', 'intersections', 'Intersections', 'Highlights nodes that overlap the dragged one with getIntersectingNodes.', () => import('./nodes/intersections').then((m) => m.IntersectionsExample)),

  // ---- Edges ----
  ex('Edges', 'edge-label-buttons', '★ Edge label renderer', 'An HTML label on the edge with a delete button.', () => import('./edges/edge-label-buttons').then((m) => m.EdgeLabelButtonsExample)),
  alias('Edges', '★ Reconnect edge', 'Drag an edge end onto another handle; dropping it on the canvas deletes the link.', 'chatbot', 'chatbot/chatbot-page.ts', 'Chatbot builder'),
  alias('Edges', 'Custom edges', 'Custom edge components with toolbars and path options.', 'components', 'components/components-page.ts', 'Components'),
  ex('Edges', 'animating-edges', 'Animating edges', 'A dot that travels along the edge path with SVG animateMotion.', () => import('./edges/animating-edges').then((m) => m.AnimatingEdgesExample)),
  ex('Edges', 'floating-edges', 'Floating edges', 'Edges that attach to the nearest side of a node instead of a fixed handle.', () => import('./edges/floating-edges').then((m) => m.FloatingEdgesExample)),
  ex('Edges', 'markers', 'Markers', 'Arrow heads and custom colors at the start and end of edges.', () => import('./edges/markers').then((m) => m.MarkersExample)),

  // ---- Interaction ----
  alias('Interaction', '★ Validation', 'isValidConnection: no self-loops, one link per source handle.', 'chatbot', 'chatbot/chatbot-page.ts', 'Chatbot builder'),
  ex('Interaction', 'prevent-cycles', '★ Prevent cycles', 'Refuses a connection that would close a loop, using getOutgoers.', () => import('./interaction/prevent-cycles').then((m) => m.PreventCyclesExample)),
  alias('Interaction', '★ Save and restore', 'Save nodes, edges and viewport with toObject() and put them back.', 'chatbot', 'chatbot/chatbot-page.ts', 'Chatbot builder'),
  ex('Interaction', 'undo-redo', '★ Undo / redo', 'withHistory from @heshorg/angular-flow/history, with Ctrl+Z and Ctrl+Y.', () => import('./interaction/undo-redo').then((m) => m.UndoRedoExample)),
  ex('Interaction', 'copy-paste', '★ Copy / paste', 'Copy, cut and paste selected nodes and the edges between them (a recipe).', () => import('./interaction/copy-paste').then((m) => m.CopyPasteExample)),
  ex('Interaction', 'context-menu', '★ Context menu', 'Right-click a node, an edge or the canvas.', () => import('./interaction/context-menu').then((m) => m.ContextMenuExample)),
  ex('Interaction', 'computing-flows', 'Computing flows', 'Number nodes feed a sum node: data flows along the edges with injectNodesData.', () => import('./interaction/computing-flows').then((m) => m.ComputingFlowsExample)),
  ex('Interaction', 'contextual-zoom', 'Contextual zoom', 'Nodes show more detail when you zoom in (injectViewport).', () => import('./interaction/contextual-zoom').then((m) => m.ContextualZoomExample)),
  alias('Interaction', 'Connection events', 'connectStart, connectEnd, click-to-connect and reconnect events.', 'events', 'events/events-page.ts', 'Events'),
  ex('Interaction', 'helper-lines', 'Helper lines', 'Alignment guides and snapping while dragging (a recipe).', () => import('./interaction/helper-lines').then((m) => m.HelperLinesExample)),
  ex('Interaction', 'touch-device', 'Touch device', 'Large handles and click-to-connect for fingers.', () => import('./interaction/touch-device').then((m) => m.TouchDeviceExample)),

  // ---- Grouping ----
  alias('Grouping', 'Sub-flows', 'Nested groups, extent: parent and expandParent.', 'sub-flows', 'sub-flows/sub-flows-page.ts', 'Sub-flows'),
  alias('Grouping', 'Dynamic grouping', 'Drop a node on a group to join it, drag it out to leave.', 'sub-flows', 'sub-flows/sub-flows-page.ts', 'Sub-flows'),
  alias('Grouping', 'Selection grouping', 'Select nodes and group them into a new parent.', 'sub-flows', 'sub-flows/sub-flows-page.ts', 'Sub-flows'),
  page('Grouping', 'sub-flows', 'Sub-flows page', 'All three grouping examples on one page.', 'sub-flows/sub-flows-page.ts', () => import('./../sub-flows/sub-flows-page').then((m) => m.SubFlowsPage)),

  // ---- Layout ----
  ex('Layout', 'dagre', '★ Dagre auto-layout', 'autoLayout(…, { engine: "dagre" }) in all four directions (also the horizontal layout).', () => import('./layout/dagre').then((m) => m.DagreExample)),
  ex('Layout', 'elk', 'ELK, multiple handles', 'autoLayout(…, { engine: "elk", ports: true }): edges leave the node at the right handle.', () => import('./layout/elk').then((m) => m.ElkExample)),
  ex('Layout', 'expand-collapse', 'Expand / collapse', 'Hide the descendants of a node and lay the rest out again.', () => import('./layout/expand-collapse').then((m) => m.ExpandCollapseExample)),

  // ---- Misc ----
  ex('Misc', 'download-image', 'Download image', 'Export the flow as a PNG with html-to-image.', () => import('./misc/download-image').then((m) => m.DownloadImageExample)),
];

/** Entries that have their own page, which are the ones with a route. */
export const PAGES = EXAMPLES.filter((e) => e.load);
