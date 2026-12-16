# @hesh/angular-flow

Node-based editors and interactive diagrams for Angular, with a React Flow-style API.
Built on [`@xyflow/system`](https://www.npmjs.com/package/@xyflow/system), the same core that powers React Flow and Svelte Flow, so dragging, zooming and connecting behave the same way.

Requires Angular 22+. Works zoneless (and with zone.js), uses signals and standalone components, renders on the server.

**Docs and live examples:** https://GITHUB_OWNER.github.io/REPO_NAME/ (the examples site, one page per feature, with the source path of each).
The full API is described in this README and in the types shipped with the package.

## Install

```bash
npm install @hesh/angular-flow
```

The first release is a release candidate, published on the `next` tag until `1.0.0`:
`npm install @hesh/angular-flow@next`.

Add the stylesheet to `angular.json` (or `@import` it in your global styles):

```json
"styles": ["node_modules/@hesh/angular-flow/styles/style.css", "src/styles.css"]
```

## Quick start

```ts
import { Component, signal } from '@angular/core';
import { FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent, type Node, type Edge } from '@hesh/angular-flow';

@Component({
  selector: 'app-root',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent, MiniMapComponent],
  template: `
    <div style="height: 100vh">
      <ng-flow [(nodes)]="nodes" [(edges)]="edges" fitView>
        <ng-flow-background />
        <ng-flow-controls />
        <ng-flow-minimap />
      </ng-flow>
    </div>
  `,
})
export class App {
  nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Hello' } },
    { id: '2', position: { x: 0, y: 100 }, data: { label: 'World' } },
  ]);
  edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);
}
```

`<ng-flow>` needs a parent with a height.

## Custom nodes

A custom node is a normal component. Declare the inputs you need (`id`, `data`, `selected`, `dragging`,
`isConnectable`, `positionAbsoluteX`, ...) and place handles with `<ng-flow-handle>`:

```ts
@Component({
  selector: 'app-question-node',
  imports: [HandleComponent],
  template: `
    <ng-flow-handle type="target" position="left" />
    {{ data().text }}
    @for (button of data().buttons; track button.id) {
      <div style="position: relative">
        {{ button.label }}
        <ng-flow-handle type="source" position="right" [id]="button.id" />
      </div>
    }
  `,
})
export class QuestionNode {
  data = input.required<{ text: string; buttons: { id: string; label: string }[] }>();
}
```

```html
<ng-flow [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="{ question: QuestionNode }" />
```

Edges pick a handle with `sourceHandle` / `targetHandle`. Add the `nodrag` class to elements inside a node
(buttons, inputs) that should not start a drag, and `nowheel` to scrollable areas.

## Custom edges

Extend `EdgeInputs` (or declare only the inputs you need) and render `<ng-flow-base-edge>`:

```ts
@Component({
  selector: 'app-button-edge',
  imports: [BaseEdgeComponent, EdgeLabelComponent],
  template: `
    <ng-flow-base-edge [path]="path()[0]" [markerEnd]="markerEnd()" />
    <ng-flow-edge-label [x]="path()[1]" [y]="path()[2]">
      <button (click)="remove()">×</button>
    </ng-flow-edge-label>
  `,
})
export class ButtonEdge extends EdgeInputs {
  private flow = inject(FlowService);
  path = computed(() => getBezierPath({
    sourceX: this.sourceX(), sourceY: this.sourceY(), sourcePosition: this.sourcePosition(),
    targetX: this.targetX(), targetY: this.targetY(), targetPosition: this.targetPosition(),
  }));
  remove() { this.flow.deleteElements({ edges: [{ id: this.id() }] }); }
}
```

Built-in edge types: `default` (bezier), `straight`, `step`, `smoothstep`.
Built-in node types: `default`, `input`, `output`, `group`.

## The flow API (`useReactFlow` equivalent)

Inject `FlowService` in any component inside `<ng-flow>` (nodes, edges, panels). For components outside the flow, put
`ngFlowProvider` around them (see below). It is also on the `(init)` output and on `FlowComponent.api`.

| Method | |
|---|---|
| `getNodes()`, `getNode(id)`, `getEdges()`, `getEdge(id)`, `getInternalNode(id)` | read |
| `setNodes()`, `setEdges()`, `addNodes()`, `addEdges()` | write |
| `updateNode(id, patch, { replace })`, `updateNodeData(id, patch, { replace })` | update nodes |
| `updateEdge(id, patch, { replace })`, `updateEdgeData(id, patch, { replace })` | update edges |
| `deleteElements({ nodes, edges })` | delete (connected edges too) |
| `toObject()` | `{ nodes, edges, viewport }`, to save and restore a flow |
| `getIntersectingNodes(nodeOrRect, partially?, nodes?)`, `isNodeIntersecting(nodeOrRect, area, partially?)` | geometry |
| `getNodesBounds(nodesOrIds)` | bounding rectangle |
| `getNodeConnections({ nodeId, type, handleId })` | connections of a node |
| `changeParent(nodeId, parentId \| null)` (alias `changeParentNode`) | move a node into or out of a parent, keeping its place on screen |
| `fitView()`, `fitBounds(rect)`, `zoomIn()`, `zoomOut()`, `zoomTo()`, `setViewport()`, `getViewport()`, `setCenter()` | viewport |
| `screenToFlowPosition()`, `flowToScreenPosition()` | coordinates (e.g. drag and drop) |
| `updateNodeInternals(id)` | re-measure after handles change |

All viewport methods take `{ duration, ease, interpolate }` (`'smooth'` or `'linear'`):

```ts
flow.zoomIn({ duration: 600, interpolate: 'linear' });
flow.setCenter(100, 100, { zoom: 1.5, duration: 800, ease: (t) => 1 - (1 - t) ** 3 });
flow.fitBounds(flow.getNodesBounds(selected), { padding: 0.5, duration: 500 });
```

Signals: `nodes`, `edges`, `viewport`, `connection`, `nodesInitialized`.

### Save and restore

```ts
const saved = JSON.stringify(flow.toObject());          // nodes, edges, viewport
const { nodes, edges, viewport } = JSON.parse(saved);
flow.setNodes(nodes); flow.setEdges(edges); flow.setViewport(viewport, { duration: 300 });
```

## Signal helpers (the React Flow hooks)

Call these in an injection context (a field initializer or constructor) inside `<ng-flow>` or an `ngFlowProvider`.
Ids may be a string or a signal.

| React Flow | Angular |
|---|---|
| `useNodes()`, `useEdges()` | `injectNodes()`, `injectEdges()` |
| `useNode(id)`, `useEdge(id)`, `useInternalNode(id)` | `injectNode(id)`, `injectEdge(id)`, `injectInternalNode(id)` |
| `useNodesData(ids)` | `injectNodesData(id \| ids)`: only `id`, `type`, `data`; quiet while nodes move |
| `useNodeConnections()` | `injectNodeConnections()` |
| `useConnection()` | `injectConnection()` or `injectConnection((c) => c.inProgress)` |
| `useViewport()` | `injectViewport()` |
| `useNodesInitialized()` | `injectNodesInitialized()` |
| `useKeyPress(key)` | `injectKeyPress('Shift')`, `injectKeyPress('Meta+s')`, `injectKeyPress(['a', 'b'])` (works anywhere) |
| `useOnSelectionChange()` | `onSelectionChange(({ nodes, edges }) => ...)` or the `(selectionChange)` output |
| `useOnViewportChange()` | `onViewportChange({ onStart, onChange, onEnd })` or `[(viewport)]` |
| `useNodeId()` | `inject(NodeContext).id` |
| `useUpdateNodeInternals()` | `FlowService.updateNodeInternals()` |
| `useNodesState()`, `useEdgesState()` | not needed: a `signal()` with `[(nodes)]` does the same |

```ts
@Component({ ... })
class Sidebar {
  readonly nodes = injectNodes();
  readonly shift = injectKeyPress('Shift');
  readonly selectedData = injectNodesData(this.selectedId); // selectedId: Signal<string>
}
```

## Using the API outside `<ng-flow>` (`ngFlowProvider`)

Like `<ReactFlowProvider>`: put `ngFlowProvider` on an element that contains the flow and the components that need it.

```html
<div ngFlowProvider>
  <app-sidebar />        <!-- inject(FlowService), injectNodes(), ... -->
  <ng-flow [(nodes)]="nodes" />
</div>
```

It also works as a host directive: `hostDirectives: [FlowProviderDirective]`. The `<ng-flow>` inside shares the
provider's state, and nodes added through the service before the flow renders are handed to it. A provider serves one
flow; a flow inside another flow's node (or a second flow) gets its own state.

## Template node and edge types

Besides component types, declare types as templates inside `<ng-flow>`. The implicit context holds the same props a
component receives as inputs. Handles, `inject(NodeContext)` and `inject(FlowService)` work in templates.

```html
<ng-flow [(nodes)]="nodes" [(edges)]="edges">
  <ng-template ngFlowNodeType="message" let-node>
    <ng-flow-handle type="target" position="left" />
    {{ node.data.text }}
    <ng-flow-handle type="source" position="right" />
  </ng-template>
  <ng-template ngFlowEdgeType="thick" let-edge>
    <ng-flow-base-edge [id]="edge.id" [path]="pathFor(edge)" />
  </ng-template>
</ng-flow>
```

An entry in `[nodeTypes]` / `[edgeTypes]` with the same name wins over a template.

## Sub-flows and grouping

A node with a `parentId` is a child: its `position` is relative to the parent, it moves with it, and it is drawn above
it. Parents can be nested as deep as you like and may appear anywhere in the `nodes` array, also after their children.

```ts
nodes = signal<Node[]>([
  { id: 'child', parentId: 'group', extent: 'parent', position: { x: 20, y: 40 }, data: {} },
  { id: 'group', type: 'group', position: { x: 0, y: 0 }, width: 300, height: 200, data: {} },
]);
```

- `extent: 'parent'` keeps a child inside its parent, also while dragging.
- `expandParent: true` makes the parent grow (and move) when the child is dragged or resized past its edge.
- `flow.changeParent(id, parentId | null)` (alias `changeParentNode`) re-parents a node and keeps it in place on screen.

Drop a node onto a group to make it a child:

```ts
onDragStop({ node }: NodeDragEvent) {
  const group = this.flow.getIntersectingNodes(node).find((n) => n.type === 'group' && n.id !== node.parentId);
  this.flow.changeParent(node.id, group?.id ?? null);
}
```

### `zIndexMode`

`<ng-flow [zIndexMode]="'basic' | 'auto' | 'manual'">` controls how stacking is calculated:

- `basic` (default): selected nodes are raised, children are one above their parent.
- `auto`: also keeps each top-level group and its children together, so a later group never ends up between an
  earlier group and its children.
- `manual`: nothing is added; node and edge `zIndex` are used as given.

Edge z-indexes follow the mode. See the demo's "Sub-flows" page and the "Collect email" sub-dialog in the chatbot builder.

## Uncontrolled mode

Without `[(nodes)]` / `[(edges)]`, pass the initial elements as `[defaultNodes]` / `[defaultEdges]`. The flow keeps
the state itself; read and change it with `FlowService` or the `inject*` helpers.

```html
<ng-flow [defaultNodes]="initialNodes" [defaultEdges]="initialEdges" />
```

## Change middleware

`[nodeChangesMiddleware]` and `[edgeChangesMiddleware]` see every change list before it is emitted and applied.
Return the changes that should go ahead:

```ts
readonly keepLocked = (changes: NodeChange[]) => changes.filter((c) => !(c.type === 'remove' && c.id === 'locked'));
```

Edges created by connecting handles (`autoConnect`) are added directly and do not pass the edge middleware.

## `<ng-flow>` inputs and outputs

**Inputs**: `nodes`, `edges` (two-way), `defaultNodes`, `defaultEdges`, `nodeChangesMiddleware`, `edgeChangesMiddleware`, `nodeTypes`, `edgeTypes`, `defaultEdgeOptions`, `fitView`, `fitViewOptions`,
`minZoom`, `maxZoom`, `defaultViewport`, `translateExtent`, `panOnDrag`, `panOnScroll`, `zoomOnScroll`, `zoomOnPinch`,
`zoomOnDoubleClick`, `nodesDraggable`, `nodesConnectable`, `elementsSelectable`, `snapToGrid`, `snapGrid`,
`nodeOrigin`, `nodeExtent`, `connectionMode`, `connectionLineType`, `connectionRadius`, `isValidConnection`,
`nodesFocusable`, `edgesFocusable`, `autoPanOnNodeFocus`, `disableKeyboardA11y`, `ariaLabelConfig`, `autoConnect`, `elevateEdgesOnSelect` (raise selected edges above nodes, default `false`), `onlyRenderVisibleElements` (default `false`, see [Performance](#performance)), `elevateNodesOnSelect`, `zIndexMode` (`'basic'` | `'auto'` | `'manual'`, default `'basic'`), `deleteKeyCode`, `selectionKeyCode`, `multiSelectionKeyCode`, `colorMode`.

**Outputs**: `nodeChanges`, `edgeChanges` (raw change lists, already applied), `connect`, `connectStart`, `connectEnd`,
`nodeClick`, `nodeDoubleClick`, `nodeDragStart`, `nodeDrag`, `nodeDragStop`, `edgeClick`, `paneClick`,
`paneContextMenu`, `moveStart`, `move`, `moveEnd`, `delete`, `init`.

By default a new connection adds an edge (`autoConnect`). Set `[autoConnect]="false"` and handle `(connect)` yourself
to control it, as you would with `onConnect` in React Flow.

## Keyboard

- **Backspace / Delete**: delete selected nodes and edges
- **Shift + drag** on the canvas: box selection
- **Ctrl / Cmd + click**: add to selection, or remove a selected node from it
- **Tab**, **Enter / Space**, **Escape**, **arrow keys**: see [Accessibility](#accessibility)

With several flows on one page, only the active flow reacts to keys: the last one the pointer entered or
clicked, or the one that has focus.

## Accessibility

Nodes and edges can be reached with Tab and used without a mouse, like in React Flow.

| Key | On a focused node | On a focused edge |
|---|---|---|
| Enter / Space | select it | select it |
| Escape | deselect it | deselect it |
| Arrow keys | move the selected nodes 5px (the snap grid step with `snapToGrid`) | |
| Shift + arrow keys | move 4× as far | |
| Backspace / Delete | delete the selection | delete the selection |

Moves respect `nodesDraggable` / `node.draggable`, `nodeExtent`, `extent: 'parent'` and the lock button of the
controls. Every move is announced in a visually hidden `aria-live` region ("Moved selected node right. New
position, x: 5, y: 0"). Keys pressed in an `<input>` inside a node are left alone, and Enter / Space on a button
inside a node reach that button.

**Inputs of `<ng-flow>`**

- `nodesFocusable`, `edgesFocusable` (default `true`): put nodes / edges in the tab order. A node's or edge's own
  `focusable` overrides it.
- `autoPanOnNodeFocus` (default `true`): focusing a node that is outside the view with the keyboard pans to it.
- `disableKeyboardA11y` (default `false`): turns off arrow-key moves, Enter / Space / Escape and the live region.
- `ariaLabelConfig`: replaces single labels. Keys and defaults are in `defaultAriaLabelConfig`, which is exported:

```html
<ng-flow [ariaLabelConfig]="labels" ... />
```
```ts
labels: Partial<AriaLabelConfig> = {
  'controls.zoomIn.ariaLabel': 'Vergrößern',
  'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) => `Knoten nach ${direction}: ${x}, ${y}`,
};
```

The labels cover node and edge descriptions, the live message, the controls (`controls.*`), the minimap
(`minimap.ariaLabel`) and handles (`handle.ariaLabel`; `<ng-flow-handle ariaLabel="…">` overrides one).

**Per node and edge**: `ariaLabel`, `ariaRole` (default `group` for focusable nodes and edges, `img` for
edges that are not focusable), `focusable` and `domAttributes` (extra attributes such as `data-*`; `id`, `style`,
`class`, `role`, `aria-label`, `tabindex` and `on*` are ignored). Give custom nodes an `ariaLabel`, because a
`group` does not take its name from its content:

```ts
nodes = [{ id: '1', position: { x: 0, y: 0 }, data: { label: 'Hello' }, ariaLabel: 'Message: Hello' }];
```

Connecting handles with the keyboard is not supported (React Flow does not either). Offer another way to create
links, for example a button in your UI that calls `addEdges`.

## Saving after drags

While a node is dragged, `nodes` and `(nodeChanges)` update on every frame, the same as React Flow.
Do not persist or push undo history on each change. Commit when the drag ends instead:

```html
<ng-flow [(nodes)]="nodes" (nodeDragStop)="save()" />
```

## Performance

### `onlyRenderVisibleElements`

```html
<ng-flow [(nodes)]="nodes" [(edges)]="edges" onlyRenderVisibleElements />
```

Renders only the nodes and edges that are in the viewport, so large flows stay fast while you pan and zoom
in. Off by default. It works like the React Flow prop:

- A node is rendered while any part of it is inside the pane, and an edge while the box around its two nodes
  overlaps the pane. Nodes that were never measured, nodes being dragged and the node with keyboard focus always stay rendered.
- Everything else keeps working on the data: selecting, box selection, deleting, `fitView`, the `FlowService` API,
  `(nodeChanges)` and the MiniMap (it still shows every node).
- Elements that are not rendered have no DOM: they cannot be reached with <kbd>Tab</kbd>, their node components
  are destroyed (and created again when they scroll back in), and so is any state inside them. Keep node state in
  `data`, not in the component.
- With the whole flow in view (for example after `fitView` on a big flow) everything is rendered, so the option helps
  most when zoomed in.

### Tips

- **Replace only what changed.** The flow keeps the internal node and edge objects of untouched elements and
  only updates the wrappers of changed ones. Update with `nodes.update(list => list.map(n => n.id === id ? { ...n, ... } : n))`
  and keep the other objects as they are. Re-creating every node object on each change makes every node update.
- **Commit on `(nodeDragStop)`**, not on every `(nodeChanges)` (see [Saving after drags](#saving-after-drags)).
  Position changes of a drag are applied once per animation frame.
- **Declare only the inputs you need** in custom node and edge components. The wrapper passes only the
  inputs a component declares, and a node whose props did not change does not recompute them.
- Use `ChangeDetectionStrategy.OnPush` and signals in custom nodes, and keep their templates cheap.
- Turn on `onlyRenderVisibleElements` from a few hundred nodes on. Hide `<ng-flow-minimap>` for very large flows
  if you see it in a profile.
- Static `[style]` objects on nodes are fine, but avoid creating a new `style` or `data` object for every node on each tick.
- Measure with the demo's **Stress** page (500, 1,000 and 2,000 nodes, FPS meter and a scripted drag and pan run).
  Numbers are in [docs/PERFORMANCE.md](../../../docs/PERFORMANCE.md).

## Server-side rendering

`<ng-flow>` renders on the server without touching `document` or `window`. Listeners, pan/zoom and
node measuring start in the browser after the first render.

## Global `process` shim

`@xyflow/system` reads `process.env.NODE_ENV`, which Angular CLI browser bundles do not define. On import, the library
sets `globalThis.process.env.NODE_ENV = 'production'` only in a browser and only if it is missing. A value your
app already defined is never changed, and nothing is added on the server.

## Theming

### Stylesheets

| Import | What it is |
|---|---|
| `@hesh/angular-flow/styles/style.css` | The full stylesheet: structure plus the default look. Use this one by default. |
| `@hesh/angular-flow/styles/base.css` | Structure and a minimal look, no theme. For fully custom designs. |
| `@hesh/angular-flow/styles/xy-theme.css` | Optional React Flow 13 theme (rounded nodes, soft shadows, accent color). Import it **after** `style.css`. |

```json
"styles": [
  "node_modules/@hesh/angular-flow/styles/style.css",
  "node_modules/@hesh/angular-flow/styles/xy-theme.css",
  "src/styles.css"
]
```

Use `base.css` instead of `style.css` (not together with it) for a custom look. Set the accent color of the theme with
`--xy-theme-primary` on `:root`.

### CSS layers

Every stylesheet is wrapped in `@layer xyflow`, as in React Flow 13. Unlayered styles always beat layered ones, so your
app styles win over the library without `!important` or extra specificity:

```css
.xy-flow__node { border-radius: 16px; } /* wins, no matter how specific the library rule is */
```

If you use your own layers, declare the order up front: `@layer reset, xyflow, app;`.

### Color mode

`colorMode` takes `'light'` (default), `'dark'` or `'system'`. The flow adds the `light` or `dark` class to `<ng-flow>`
(`color-scheme` and the `light-dark()` colors follow it). `'system'` reads `prefers-color-scheme`, updates live when the OS
setting changes, and removes its listener when the flow is destroyed. On the server `'system'` adds no class, so the
`color-scheme: light dark` default paints the right theme without a flash. `FlowComponent.resolvedColorMode()` returns
the class in effect, and `resolveColorMode(mode, prefersDark)` is exported for your own code.

The stylesheet uses the same CSS variables as React Flow (`--xy-node-background-color`, `--xy-edge-stroke`,
`--xy-handle-background-color`, ...). The demo's **Theming** page shows a light/dark/system switcher, `xy-theme.css`,
Tailwind-style utility classes and a "turbo flow" look.

## Add-ons

Optional pieces with their own entry points. They are not part of the core bundle and the core package never depends on
their libraries.

### Auto-layout: `@hesh/angular-flow/layout`

Arranges nodes with [dagre](https://www.npmjs.com/package/@dagrejs/dagre) or [ELK](https://www.npmjs.com/package/elkjs).
Both are **optional peer dependencies**: install the one you use.

```bash
npm install @dagrejs/dagre     # and/or: npm install elkjs
```

Tell the add-on how to load an engine once, at startup. You write the `import()`, so your bundler only sees the engine
you installed and puts it in its own lazy chunk (it is downloaded the first time `autoLayout` runs):

```ts
import { registerLayoutEngine } from '@hesh/angular-flow/layout';

registerLayoutEngine('dagre', () => import('@dagrejs/dagre'));
registerLayoutEngine('elk', () => import('elkjs/lib/elk.bundled.js'));
```

```ts
import { autoLayout } from '@hesh/angular-flow/layout';

async arrange() {
  const nodes = await autoLayout(this.flow.getNodes(), this.flow.getEdges(), { engine: 'dagre', direction: 'LR' });
  this.flow.setNodes(nodes);
  this.flow.fitView({ duration: 300 });
}
```

`autoLayout(nodes, edges, options)` returns new nodes with new positions; edges are not changed.

| Option | |
|---|---|
| `engine` | `'dagre'` or `'elk'` |
| `direction` | `'TB'` (default), `'BT'`, `'LR'`, `'RL'` |
| `nodeSpacing`, `layerSpacing` | space within a rank (50) and between ranks (80) |
| `defaultSize` | size of a node that has no `measured` size and no `width` / `height` (150 × 50) |
| `setHandlePositions` | also set `sourcePosition` / `targetPosition` to match the direction (default `true`) |
| `ports` | ELK only: one port per handle id used by edges, in the order of `node.handles` (or of the edges), so an edge leaves the node at its own handle and they do not cross |
| `elkOptions` | ELK only: extra layout options |
| `load` | load the engine for this call instead of the registered loader |

Only top-level nodes are laid out. Children keep their position inside their parent, and an edge to a child counts as
an edge to its group. Hidden nodes are left alone. Measure first: call it once `injectNodesInitialized()` is `true`,
or pass `defaultSize`. See the demo's "Dagre auto-layout", "ELK, multiple handles" and "Expand / collapse" examples and
the chatbot builder's **Auto-layout** button.

### Undo and redo: `@hesh/angular-flow/history`

```ts
import { withHistory } from '@hesh/angular-flow/history';

@Component({ hostDirectives: [FlowProviderDirective], ... })
class Editor {
  readonly history = withHistory(inject(FlowService), { keyboard: true, debounce: 300 });
}
```

```html
<button (click)="history.undo()" [disabled]="!history.canUndo()">Undo</button>
<button (click)="history.redo()" [disabled]="!history.canRedo()">Redo</button>
```

Every settled change to the nodes or edges is one step: adding, deleting, editing data, connecting, a whole drag or
resize. Selecting and measuring are not steps. Call it in an injection context inside `<ng-flow>` or an `ngFlowProvider`
(or pass `injector`). The source can be anything with `nodes`, `edges`, `setNodes` and `setEdges` (and an optional
`ready` signal), so it also works with plain signals.

| | |
|---|---|
| `undo()`, `redo()`, `canUndo()`, `canRedo()`, `clear()` | |
| `transaction(fn)` | everything `fn` changes is one step |
| `pause()`, `resume()` | stop recording; the changes made meanwhile become one step on `resume()` |
| `maxSize` | steps to remember (100) |
| `debounce` | milliseconds: changes that follow each other that closely become one step (typing in an inspector) |
| `keyboard` | Ctrl/Cmd+Z undoes, Ctrl+Y or Ctrl/Cmd+Shift+Z redoes, except while typing in a field |

With several flows on one page, `keyboard: true` listens on the whole document: enable it on one editor only.

## Recipes

Small pieces of app code that were not worth a dependency. They live in the demo; copy the file and adjust it.

| Recipe | Where | What it does |
|---|---|---|
| Copy, cut, paste | `projects/demo/src/app/shared/clipboard.ts` | `createFlowClipboard(flow)` copies the selected nodes (a selected group takes its children) and the edges between them, and pastes them with new ids, offset or at a given position (`paste(at)`). A child whose parent was not copied becomes a top-level node where it was. `bindClipboardKeys` adds Ctrl/Cmd+C, X and V. |
| Context menu | `projects/demo/src/app/shared/context-menu.ts` | A small accessible menu. Open it from `(nodeContextMenu)`, `(edgeContextMenu)`, `(selectionContextMenu)` or `(paneContextMenu)` (the pane event fires only for the empty canvas) with the event's `clientX` / `clientY`. |
| Helper lines | `projects/demo/src/app/shared/helper-lines.ts` | A `[nodeChangesMiddleware]` that snaps the dragged node to the edges and centers of the others, plus a `<ng-flow-viewport-portal>` that draws the lines. The change that ends a drag carries the raw pointer position, so keep the last snapped one (`SnapState`). |
| Delete middle node | `projects/demo/src/app/shared/reconnect-around.ts` | `bridgeDeletedNodes(nodes, edges, remainingEdges)` from the `(delete)` event returns the edges that join the neighbours of the deleted nodes, keeping the handles. |

All of them are shown on the demo's example pages (`npm start`): the sidebar lists every example, grouped like the
roadmap, with a short description and the path of its source.

## Compatibility

| | Supported |
|---|---|
| Angular | `^22.0.0` (`@angular/core`, `@angular/common`) |
| Change detection | zoneless (default in Angular 22) and zone.js: both are tested |
| Server-side rendering | yes: the flow renders its nodes and edges on the server, listeners start in the browser |
| Optional peers | `@dagrejs/dagre` or `elkjs`, only for `@hesh/angular-flow/layout` |

See [docs/COMPATIBILITY.md](https://github.com/GITHUB_OWNER/REPO_NAME/blob/main/docs/COMPATIBILITY.md) for how it is tested and how the supported Angular range is extended.

## Contributing

Bug reports and pull requests are welcome at https://github.com/GITHUB_OWNER/REPO_NAME. Clone the repository, run
`npm ci` and `npm start` for the examples site, `npm run test:coverage` for the unit tests and `npm run e2e` for the
browser tests. Add a changeset (`npm run changeset`) to every pull request that changes behaviour. The full guide is
[CONTRIBUTING.md](https://github.com/GITHUB_OWNER/REPO_NAME/blob/main/CONTRIBUTING.md).

## License

MIT. Includes styles adapted from `@xyflow/system` (MIT, © webkid GmbH).
