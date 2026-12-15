# @hesh/angular-flow

Node-based editors and interactive diagrams for Angular, with a React Flow-style API.
Built on [`@xyflow/system`](https://www.npmjs.com/package/@xyflow/system), the same core that powers React Flow and Svelte Flow, so dragging, zooming and connecting behave the same way.

Requires Angular 22+. Works zoneless, uses signals and standalone components.

## Install

```bash
npm install @hesh/angular-flow
```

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

Inject `FlowService` in any component inside `<ng-flow>` (nodes, edges, panels), or reach it from outside via
`viewChild(FlowComponent).api` or the `(init)` output:

| Method | |
|---|---|
| `getNodes()`, `getNode(id)`, `getEdges()`, `getEdge(id)`, `getInternalNode(id)` | read |
| `setNodes()`, `setEdges()`, `addNodes()`, `addEdges()` | write |
| `updateNode(id, patch)`, `updateNodeData(id, patch)`, `updateEdge(id, patch)` | update |
| `deleteElements({ nodes, edges })` | delete (connected edges too) |
| `fitView()`, `zoomIn()`, `zoomOut()`, `zoomTo()`, `setViewport()`, `getViewport()`, `setCenter()` | viewport |
| `screenToFlowPosition()`, `flowToScreenPosition()` | coordinates (e.g. drag and drop) |
| `updateNodeInternals(id)` | re-measure after handles change |

Signals: `nodes`, `edges`, `viewport`, `connection`, `nodesInitialized`.

## `<ng-flow>` inputs and outputs

**Inputs**: `nodes`, `edges` (two-way), `nodeTypes`, `edgeTypes`, `defaultEdgeOptions`, `fitView`, `fitViewOptions`,
`minZoom`, `maxZoom`, `defaultViewport`, `translateExtent`, `panOnDrag`, `panOnScroll`, `zoomOnScroll`, `zoomOnPinch`,
`zoomOnDoubleClick`, `nodesDraggable`, `nodesConnectable`, `elementsSelectable`, `snapToGrid`, `snapGrid`,
`nodeOrigin`, `nodeExtent`, `connectionMode`, `connectionLineType`, `connectionRadius`, `isValidConnection`,
`autoConnect`, `elevateEdgesOnSelect` (raise selected edges above nodes, default `false`), `deleteKeyCode`, `selectionKeyCode`, `multiSelectionKeyCode`, `colorMode`.

**Outputs**: `nodeChanges`, `edgeChanges` (raw change lists, already applied), `connect`, `connectStart`, `connectEnd`,
`nodeClick`, `nodeDoubleClick`, `nodeDragStart`, `nodeDrag`, `nodeDragStop`, `edgeClick`, `paneClick`,
`paneContextMenu`, `moveStart`, `move`, `moveEnd`, `delete`, `init`.

By default a new connection adds an edge (`autoConnect`). Set `[autoConnect]="false"` and handle `(connect)` yourself
to control it, as you would with `onConnect` in React Flow.

## Keyboard

- **Backspace / Delete**: delete selected nodes and edges
- **Shift + drag** on the canvas: box selection
- **Ctrl / Cmd + click**: add to selection, or remove a selected node from it

With several flows on one page, only the active flow reacts to keys: the last one the pointer entered or
clicked, or the one that has focus.

## Saving after drags

While a node is dragged, `nodes` and `(nodeChanges)` update on every frame, the same as React Flow.
Do not persist or push undo history on each change. Commit when the drag ends instead:

```html
<ng-flow [(nodes)]="nodes" (nodeDragStop)="save()" />
```

## Server-side rendering

`<ng-flow>` renders on the server without touching `document` or `window`. Listeners, pan/zoom and
node measuring start in the browser after the first render.

## Global `process` shim

`@xyflow/system` reads `process.env.NODE_ENV`, which Angular CLI browser bundles do not define. On import, the library
sets `globalThis.process.env.NODE_ENV = 'production'` only in a browser and only if it is missing. A value your
app already defined is never changed, and nothing is added on the server.

## Theming

The stylesheet uses the same CSS variables as React Flow (`--xy-node-background-color`, `--xy-edge-stroke`,
`--xy-handle-background-color`, ...). Set `colorMode="dark"` for the dark theme.

## License

MIT. Includes styles adapted from `@xyflow/system` (MIT, © webkid GmbH).
