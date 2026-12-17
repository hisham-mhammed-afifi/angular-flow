# @heshorg/angular-flow roadmap

Goal: feature parity with **React Flow 13** (`@xyflow/react` 13.1.0), with an Angular-native API
(signals, standalone components, zoneless, OnPush).

How this plan was made:
- Installed `@xyflow/react` 13.1.0 and listed its public API: 107 `<ReactFlow>` props, about 25 hooks,
  the `useReactFlow()` instance methods, and the props of every plugin component.
- Went through the 65 examples on reactflow.dev and tried the key ones (add node on edge drop,
  reconnect edge, sub-flows).
- Read the React Flow 13 release notes. That release focuses on per-node subscriptions for
  performance, easier parent and group handling, automatic dark/light mode, CSS layers and `xy-theme.css`.

Every feature below lists:
- **React Flow**: the API it mirrors.
- **Angular API**: what it will look like here.
- **How**: which `@xyflow/system` pieces to reuse and which files to change.
- **Done when**: how it is tested.
- **Size**: S (under 1 day), M (2–4 days), L (1–2 weeks).

---

## Status: v0.1 (done)

| Area | Shipped |
|---|---|
| Canvas | `<ng-flow>`, pan, zoom, fit view, `minZoom`/`maxZoom`, `translateExtent`, `defaultViewport`, pan on scroll |
| Data | `[(nodes)]` / `[(edges)]` two-way binding, `(nodeChanges)` / `(edgeChanges)`, `applyNodeChanges` / `applyEdgeChanges` |
| Nodes | built-in `default`, `input`, `output`, `group`; custom node components; dragging, snap to grid, `dragHandle`, `nodrag` |
| Handles | `<ng-flow-handle>`, several per node, `isConnectable`, `isConnectableStart` / `isConnectableEnd`, per-handle validation |
| Edges | `default` (bezier), `straight`, `step`, `smoothstep`; `<ng-flow-base-edge>`, `<ng-flow-edge-label>`, markers, animated edges |
| Connecting | drag to connect, connection line (4 types), `isValidConnection`, `connectionMode`, `connectionRadius`, `autoConnect` |
| Selection | click, Ctrl/Cmd multi-select, Shift + drag box selection, edge selection |
| Delete | Backspace / Delete, `deletable: false`, connected edges removed too |
| Plugins | `<ng-flow-background>`, `<ng-flow-controls>`, `<ng-flow-minimap>`, `<ng-flow-panel>` |
| API | `FlowService` (`getNodes`, `updateNodeData`, `deleteElements`, `fitView`, `screenToFlowPosition`, …) |
| Demo | chatbot builder (palette drag and drop, multi-button questions, inspector, JSON export), basic example |

---

## Phase 0: Fix known issues in v0.1 (before new features) ✅ done

Still open from Phase 0: the upstream xyflow issue for a safe `process` check (0.3), and a full SSR setup (`@angular/ssr`) in the demo (0.2). `<ng-flow>` itself is covered by an SSR smoke test in `flow.ssr.spec.ts`.

Found while building and testing v0.1.

| # | Issue | Fix | Size |
|---|---|---|---|
| ✅ 0.1 | Keyboard listeners are global. With two flows on a page, Delete removes the selection in both. | Track the "active" flow: the last flow the pointer was in, or the one that has focus. Only that flow reacts to keys. React Flow uses the same approach. | S |
| ✅ 0.2 | `document` and `window` are used in the constructor, which breaks SSR. | Move the listeners into `afterNextRender`, and keep the `ResizeObserver` behind a browser check. Add an SSR smoke test in the demo. | S |
| ✅ 0.3 | The `process.env.NODE_ENV` shim defines a global `process`. | Keep it, but guard it so it only runs in browsers and only when missing. Document it in the README. Open an issue upstream at xyflow asking for a safe check. | S |
| ✅ 0.4 | Ctrl/Cmd + click on an already selected, draggable node does not deselect it. | Handle the toggle on `click` when the pointer did not move, the way React Flow's `handleNodeClick` does. | S |
| ✅ 0.5 | Each drag frame writes the whole nodes array, which emits `nodesChange` 60 times a second. | Keep it (React Flow does the same), but measure it in Phase 7. Add a `nodeDragStop`-based "commit" pattern to the docs. | S |
| ✅ 0.6 | Edges are not raised when selected. | Implement `elevateEdgesOnSelect` (z-index is already computed by `getElevatedEdgeZIndex`). | S |
| ✅ 0.7 | No tests. | Add Vitest unit tests for `FlowStore` (changes, selection, delete) as a safety net before Phase 1. | M |

---

## Phase 1: Core interaction parity (v0.2) ✅ done

Notes on how it differs from the plan above:
- Edge anchors are enabled by `[edgesReconnectable]` (default `true`), not by a bound `(reconnect)` output, because Angular cannot tell whether an output is bound. With `autoConnect` the edge is updated for you.
- `deleteElements` (store and `FlowService`) now emits `(edgesDelete)`, `(nodesDelete)` and `(delete)`, and runs `[beforeDelete]`.
- `[(viewport)]` is a `model()`, so `(viewportChange)` is the matching output.
- In a `ngFlowConnectionLine` template, SVG elements need the `svg:` prefix (`<svg:path>`).
- Arrow-key moves of the selected nodes were done in Phase 5. Not done: `connectionDragThreshold`.
- Demo: reconnect, delete-on-drop and add-node-on-edge-drop in the chatbot builder; an `/events` page that logs every output.

### ✅ 1.1 Edge reconnection
- **React Flow**: `edgesReconnectable`, `edge.reconnectable` (`true | 'source' | 'target'`), `reconnectRadius`,
  `onReconnect`, `onReconnectStart`, `onReconnectEnd`, `reconnectEdge()`.
- **Angular API**: `[edgesReconnectable]`, `[reconnectRadius]`, `(reconnect)`, `(reconnectStart)`, `(reconnectEnd)`.
  When `autoConnect` is on, `reconnectEdge` is applied automatically.
- **How**: render two invisible `<circle class="xy-flow__edgeupdater">` anchors at the ends of each edge in
  `edge-wrapper.component.ts`. On pointerdown, call `XYHandle.onPointerDown` with
  `edgeUpdaterType: 'source' | 'target'` and `onReconnectEnd`, the same way the React Flow `EdgeWrapper` does.
  Add the `updating` class while dragging.
- **Done when**: you can drag either end of an edge to another handle, an invalid drop restores the edge,
  and the "drop on the pane to delete" pattern (`delete-edge-on-drop` example) works.
- **Size**: M

### ✅ 1.2 Selection modes and the selected-nodes box
- **React Flow**: `selectionOnDrag`, `selectionMode` (`partial | full`), `panActivationKeyCode` (Space),
  `zoomActivationKeyCode`, `autoPanOnSelection`, `<NodesSelection>` (a box around the selected nodes that
  can be dragged), `onSelectionStart/End`, `onSelectionDragStart/Drag/Stop`, `onSelectionContextMenu`,
  `onSelectionChange`.
- **Angular API**: matching inputs and outputs, plus `(selectionChange)` emitting `{ nodes, edges }`.
- **How**: add `SelectionMode` to `selectInRect` (the `partially` flag of `getNodesInside`). Add a
  `NodesSelectionComponent` in the viewport, using `getInternalNodesBounds` of the selected nodes, and drag it
  with an `XYDrag` instance that has no `nodeId` (multi-drag). Track key state for Space (pan) in the store.
- **Done when**: you can select without Shift when `selectionOnDrag` is on, hold Space to pan,
  drag the whole selection, and full mode only selects nodes that are completely inside the box.
- **Size**: M

### ✅ 1.3 Complete event set
- **React Flow**: node `mouseenter/move/leave/contextmenu`; edge `doubleclick/contextmenu/mouseenter/move/leave`;
  pane `mouseenter/move/leave`, `onPaneScroll`; `onNodesDelete`, `onEdgesDelete`; `onBeforeDelete`
  (async veto); `onError`; `onViewportChange` with a controlled `viewport`.
- **Angular API**: outputs with the same names, without the `on` prefix. `[(viewport)]` model.
  `[beforeDelete]` input of type `(params) => Promise<boolean | { nodes, edges }>`.
- **How**: host listeners in the node and edge wrappers. Pass `onBeforeDelete` to `getElementsToRemove`
  (it already supports it). Sync the `viewport` model by calling `panZoom.syncViewport()` in an effect.
- **Done when**: every output fires in the demo's event log page, and deleting can be cancelled with a confirm dialog.
- **Size**: M

### ✅ 1.4 Click to connect
- **React Flow**: `connectOnClick` (default `true`), `onClickConnectStart`, `onClickConnectEnd`.
- **How**: on handle click, store a "click start handle" in `FlowStore`. On the second click, call
  `XYHandle.isValid` and then `onConnect`. Add the `clickconnecting` class.
- **Done when**: clicking one handle and then another creates an edge. This makes touch devices usable.
- **Size**: S

### ✅ 1.5 Custom connection line
- **React Flow**: `connectionLineComponent`, `connectionLineStyle`, `connectionLineContainerStyle`.
- **Angular API**: `<ng-template ngFlowConnectionLine let-connection>` content child, plus a
  `[connectionLineStyle]` input.
- **Done when**: the `custom-connectionline` example works.
- **Size**: S

### ✅ 1.6 Connection helpers
- **React Flow**: `useNodeConnections({ handleType, handleId })`, the `connection-limit` example,
  `getNodeConnections()`, `useConnection()`.
- **Angular API**: `injectNodeConnections({ handleType?, handleId? })` returns a `Signal<NodeConnection[]>`,
  read from `store.connectionLookup` (already filled by `updateConnectionLookup`).
- **Done when**: a handle can be limited to one connection with
  `[isConnectable]="connections().length < 1"`.
- **Size**: S

---

## Phase 2: Components parity (v0.3) ✅ done

Notes on how it differs from the plan above:
- Toolbars, the viewport portal and lifted edge labels render through portal layers in `<ng-flow>` (templates registered with `FlowStore.portals`), so they keep the injector of where they were declared.
- `<ng-flow [edgeLabelsAboveNodes]>` moves all HTML edge labels (`BaseEdgeComponent`, `<ng-flow-edge-label>`) into a layer above the nodes. `<ng-flow-edge-toolbar>` uses the same layer.
- The MiniMap click output is `(minimapClick)` (not `(click)`, which would also fire for native clicks). MiniMap `nodeColor` / `nodeStrokeColor` / `nodeClassName` functions receive the user node.
- Controls outputs are now `(zoomIn)`, `(zoomOut)`, `(fitView)` and `(interactiveChange)`. The old `*Click` outputs were removed.
- Edge labels are HTML. `labelBgStyle` / `labelStyle` accept React-style SVG keys (`fill`, `stroke`). `<svg:g ng-flow-edge-text>` is the SVG `EdgeText` for custom edges.
- `EdgeContext` (like `NodeContext`) gives edge components their id and edge.
- Demo: a `/components` page, and a duplicate / delete node toolbar in the chatbot builder.


### ✅ 2.1 NodeResizer and NodeResizeControl
- **React Flow**: `<NodeResizer>` (`minWidth`, `minHeight`, `maxWidth`, `maxHeight`, `keepAspectRatio`,
  `isVisible`, `color`, `handleStyle`, `lineStyle`, `autoScale`, `shouldResize`, `onResizeStart/Resize/End`)
  and `<NodeResizeControl>` (`position`, `variant: handle | line`, `resizeDirection`).
- **How**: wrap `XYResizer` from `@xyflow/system`. Its `onChange` gives position and dimension changes, which go
  to `store.triggerNodeChanges`. Read the node id from `NodeContext`. The styles are in `node-resizer.css`,
  which `build-css.mjs` will include.
- **Done when**: the `node-resizer` example works, including child nodes inside a resized group.
- **Size**: M

### ✅ 2.2 NodeToolbar
- **React Flow**: `<NodeToolbar nodeId? isVisible? position offset align>`. It is shown when the node is
  selected, does not scale with zoom, and can attach to several nodes.
- **How**: render the toolbar into a toolbar layer outside the viewport transform. Position it with
  `getNodeToolbarTransform` from `@xyflow/system`. Inside a node, default to the node from `NodeContext`.
- **Done when**: the `node-toolbar` example works, including when zoomed and with a multi-node toolbar.
- **Size**: M

### ✅ 2.3 EdgeToolbar
- **React Flow**: `<EdgeToolbar edgeId x y …>` (new in v12.10 / 13), built on `EdgeToolbarBaseProps`.
- **How**: the same layer as the NodeToolbar. Use `getEdgeToolbarTransform` from `utils/edge-toolbar.ts`.
- **Size**: S

### ✅ 2.4 ViewportPortal and an edge label layer
- **React Flow**: `<ViewportPortal>` renders content in flow coordinates. `<EdgeLabelRenderer>` renders edge labels
  as HTML above edges.
- **Angular API**: `<ng-flow-viewport-portal>` uses content projection into a slot inside the viewport (an
  `ng-template` that the flow renders with `NgTemplateOutlet`). Our edge labels are already HTML. Add an option to
  render them in a shared layer above the nodes, so a label is never covered by a node.
- **Size**: S

### ✅ 2.5 Edge text and label styling
- **React Flow**: `labelStyle`, `labelShowBg`, `labelBgStyle`, `labelBgPadding`, `labelBgBorderRadius`, `<EdgeText>`.
- **How**: add these fields to the `Edge` type and pass them through to `BaseEdgeComponent`.
- **Size**: S

### ✅ 2.6 Remaining edge types and path options
- **React Flow**: `simplebezier` (`getSimpleBezierPath`); `pathOptions` (`curvature`, `offset`, `borderRadius`, `stepPosition`).
- **How**: port `getSimpleBezierPath`, which lives in `@xyflow/react` and not in the system package (about 40 lines).
  Pass `pathOptions` to the path functions.
- **Size**: S

### ✅ 2.7 Complete the plugins
- **Controls**: `<ng-flow-control-button>`, `fitViewOptions`, `(fitView)`, `(zoomIn)`, `(zoomOut)`, `(interactiveChange)`. Size S.
- **MiniMap**: `nodeClassName`, `nodeStrokeWidth`, `maskStrokeColor` / `maskStrokeWidth`, `(click)` with the flow position,
  `(nodeClick)`, `inversePan`, `zoomStep`, `offsetScale`, `ariaLabel`, and a custom node template
  (`<ng-template ngFlowMiniMapNode let-node>`). Size S.
- **Background**: several layered backgrounds (`id`), `offset`, `patternClassName`, `className`. Size S.

---

## Phase 3: State and API parity, the "hooks" (v0.4) ✅ done

React Flow 13 split its store so components subscribe only to what they use. With signals we get that
naturally, but we need the same entry points.

### ✅ 3.1 FlowService parity with `useReactFlow()`
Add: `toObject()` (nodes, edges, viewport, for saving and restoring), `updateEdgeData()`, `getIntersectingNodes()`,
`isNodeIntersecting()`, `getNodesBounds()`, `getNodeConnections()`, `changeParentNode()` (new in 13),
and an `options` argument (`duration`, `ease`, `interpolate`) on all viewport methods.
- **Size**: M

### ✅ 3.2 Signal helpers, one per React Flow hook
| React Flow hook | Angular helper (call it in an injection context) |
|---|---|
| `useNodes()`, `useEdges()` | `injectNodes()`, `injectEdges()`: `Signal<Node[]>` |
| `useNode(id)`, `useEdge(id)`, `useInternalNode(id)` | `injectNode(id)`, `injectEdge(id)`, `injectInternalNode(id)` (id may be a signal) |
| `useNodesData(ids)`, `useEdgesData(ids)` | `injectNodesData(ids)` |
| `useNodeConnections()` | `injectNodeConnections()` (see 1.6) |
| `useConnection()` | `injectConnection()` |
| `useViewport()` | `injectViewport()` |
| `useNodeId()` | `inject(NodeContext).id` (exists) |
| `useNodesInitialized()` | `injectNodesInitialized()` |
| `useKeyPress(key)` | `injectKeyPress('Shift')`: `Signal<boolean>` |
| `useOnSelectionChange()`, `useOnViewportChange()` | `(selectionChange)` / `(viewportChange)` outputs, plus the helpers `onSelectionChange(fn)` and `onViewportChange(fn)` |
| `useUpdateNodeInternals()` | `FlowService.updateNodeInternals()` (exists) |
| `useNodesState()`, `useEdgesState()` | not needed: `signal()` with `[(nodes)]` covers it. Document this. |
| `experimental_useOnNodesChangeMiddleware` | `[nodeChangesMiddleware]` input: `(changes) => changes` |
- **Size**: M

### ✅ 3.3 FlowProvider: use the API outside `<ng-flow>`
- **React Flow**: `<ReactFlowProvider>`. It lets a sidebar or a toolbar next to the canvas use `useReactFlow()`.
- **Angular API**: a `ngFlowProvider` directive on any wrapper element. It provides `FlowStore` and `FlowService`.
  `<ng-flow>` reuses the parent's store if there is one (`inject(FlowStore, { optional: true, skipSelf: true })`).
- **Why it matters**: in the chatbot demo, the palette and inspector live outside the canvas. Today they need
  `viewChild(FlowComponent)`.
- **Size**: S

### ✅ 3.4 Template-based node and edge types
- An Angular-only convenience, in addition to component types:
  ```html
  <ng-flow>
    <ng-template ngFlowNodeType="message" let-node>…</ng-template>
  </ng-flow>
  ```
- **How**: a `contentChildren(NodeTypeTemplateDirective)` map. The wrapper renders it with `NgTemplateOutlet` and a
  context of the node props.
- **Size**: S

### ✅ 3.5 `defaultNodes` / `defaultEdges` (uncontrolled mode)
- **Size**: S

---

## Phase 4: Sub-flows and grouping (v0.5) ✅ done

Most of the logic already exists in `@xyflow/system` (`adoptUserNodes`, `parentLookup`, `handleExpandParent`).
What was missing was testing and the Angular side.

Done: `zIndexMode` is now an input of `<ng-flow>` (system's modes are `basic` default, `auto` = elevated sub-flows, `manual`) and is passed to `adoptUserNodes`, `updateNodeInternals` and `getElevatedEdgeZIndex`; changing it re-adopts the nodes. Dragging an `expandParent` child now applies `handleExpandParent` (like React Flow). `updateNodeInternals` no longer calls `updateAbsolutePositions`, which broke deep nesting when a parent came after its children. Specs in `phase4.spec.ts`. Demos: the "Sub-flows" page, and a reusable "Collect email" sub-dialog in the chatbot builder.

| Feature | React Flow | Work | Size |
|---|---|---|---|
| ✅ Child nodes | `parentId`, positions relative to the parent | check that the absolute positions are rendered right and the parent z-order is kept | S |
| ✅ `extent: 'parent'` | children cannot leave the parent | already passed to `XYDrag`; needs a test | S |
| ✅ `expandParent` | the parent grows when a child is dragged out | apply the dimension changes returned by `updateNodeInternals` | S |
| ✅ `changeParentNode()` | React Flow 13 utility | port it to `FlowService` | S |
| ✅ Dynamic grouping | drop a node onto a group to make it a child | demo example using `getIntersectingNodes` | M |
| ✅ Selection grouping | group the selected nodes into a new parent | demo example | S |
| ✅ Order independence | parents may appear after children (React Flow 13) | already handled by system 1.0 `adoptUserNodes`; needs a test | S |
| ✅ `zIndexMode` | `basic` / `elevated` / manual | pass it to `adoptUserNodes` and `getElevatedEdgeZIndex` | S |

For chatbots, groups are useful as "sub-dialogs", e.g. a reusable "collect email" block.

---

## Phase 5: Accessibility and keyboard (v0.6) ✅ done

Done: inputs `nodesFocusable`, `edgesFocusable`, `autoPanOnNodeFocus`, `disableKeyboardA11y` and `ariaLabelConfig` (merged over `defaultAriaLabelConfig` with `mergeAriaLabelConfig`); `focusable`, `ariaRole`, `ariaLabel` and `domAttributes` per node and edge. `<ng-flow>` renders the A11yDescriptions equivalent: two hidden description elements linked with `aria-describedby`, and a visually hidden `aria-live="assertive"` region. Nodes: Enter / Space select, Escape deselects, arrow keys move the selected nodes through `FlowStore.moveSelectedNodes` (5px, Shift 4×, snap grid, `nodeExtent`, `extent: 'parent'`, `expandParent`) and announce the new position; focusing a node outside the view pans to it. Edges: Enter / Space / Escape. The selection box takes focus and moves with the arrows. Controls, MiniMap and handles are labelled from `ariaLabelConfig`. Specs in `phase5.spec.ts`. Demo: the chatbot builder works from the keyboard (palette buttons add a block, select it and focus it; labelled nodes, inspector region, export dialog with Escape and focus return); axe (`window.axe` in dev mode) reports no serious or critical issues on any demo page.

Open: connecting handles from the keyboard (React Flow has none either), and `edge.ariaLabel = null` to drop the default label.


- **React Flow**: `nodesFocusable`, `edgesFocusable`, `autoPanOnNodeFocus`, `ariaLabelConfig`, `ariaRole` and
  `domAttributes` per node, `A11yDescriptions` (a live region), arrow keys move selected nodes, Enter/Space select,
  Escape deselects.
- **How**: tabindex and roles exist already. Add keydown on the node wrapper: arrow keys call
  `updateNodePositions` (Shift moves 4×). Add a visually hidden `aria-live` region and the
  `defaultAriaLabelConfig` from `@xyflow/system`.
- **Done when**: the whole demo can be used with the keyboard, and an axe check passes on the demo.
- **Size**: M

---

## Phase 6: Styling and theming (v0.7) ✅ done

| Feature | Work | Size |
|---|---|---|
| ✅ `colorMode="system"` | detect with `matchMedia('(prefers-color-scheme: dark)')` and update live (React Flow 13 does this) | S |
| ✅ CSS layers | wrap the stylesheet in `@layer xyflow` so app styles always win without `!important` (React Flow 13) | S |
| ✅ `base.css` | a minimal stylesheet with no theme, for fully custom looks | S |
| ✅ `xy-theme.css` | port React Flow 13's new theme as an optional import | S |
| ✅ Examples | dark mode, Tailwind, "turbo flow" styling | S |

`scripts/build-css.mjs` generates `style.css`, `base.css` and `xy-theme.css` from the `@xyflow/system` sources, each wrapped in `@layer xyflow`. `xy-theme.css` is the shared xyflow theme that ships in `@xyflow/system` (React Flow 13's theme). The demo has a Theming page and a dark-mode switcher.

---

## Phase 7: Performance (v0.8) ✅ done

| Item | Work | Size |
|---|---|---|
| ✅ Benchmark | "Stress" demo page (500 / 1,000 / 2,000 nodes, live FPS, scripted drag and pan run, also `window.ngFlowBench`). Numbers in [PERFORMANCE.md](PERFORMANCE.md) | S |
| ✅ `onlyRenderVisibleElements` | only render nodes and edges in the viewport (`getNodesInside` and `isEdgeVisible` from the system package) | M |
| ✅ Fine-grained updates | stable internal node objects, stable `RenderedEdge` objects (cached by edge and node identity), MiniMap item cache, and wrapper host state applied by effects instead of host bindings. A spec proves that unchanged wrappers do not recompute `componentInputs`. | M |
| ✅ Drag path | position changes batched per animation frame (`queueNodePositions`), only edges connected to a changed node are recomputed | M |
| ✅ Measuring | one shared `ResizeObserver` (done); re-measuring goes through the observer (`unobserve` + `observe`) instead of reading layout in a frame callback; no-op reports are skipped | S |

Notes on how it differs from the plan above:
- The biggest cost was not in the store. Angular runs the host bindings of every wrapper in a `@for` whenever the loop's view is checked, so one moving node re-evaluated about 2,000 host bindings per frame. `NodeWrapperComponent` and `EdgeWrapperComponent` now compute a `hostState` (class, attributes, styles) and apply only the differences from an effect (`host-state.ts`).
- Batching lives in `queueNodePositions`, which XYDrag calls. `updateNodePositions` itself is still synchronous (the keyboard path and tests use it).
- Not reached: 60 fps while **all** 1,000 nodes move at once (about 7 fps in the benchmark). Every frame writes 1,000 transforms and 968 edge paths, which is browser work. Dragging one node at 1,000 nodes went from about 9 to about 50 fps. See [PERFORMANCE.md](PERFORMANCE.md).
- `onlyRenderVisibleElements`: Tab does not reach nodes that are not rendered (the same as React Flow).

Target: 1,000 nodes drag at 60 fps on a mid-range laptop. React Flow 13 states similar goals.

---

## Phase 8: Examples and utilities (v0.9) ✅ done

The demo app is now the examples site: a sidebar grouped like the table below, one lazy route per example, a short
description and the path of the source file above each. The registry is `projects/demo/src/app/examples/registry.ts`.
Examples that an existing demo page already shows are links to it (marked "↗" in the sidebar), not copies. The ones most
useful for a **chatbot builder** come first (★).

| Group | Examples |
|---|---|
| Nodes | ✅ ★ delete middle node, ✅ ★ update node, ✅ ★ add node on edge drop (chatbot builder), ✅ connection limit (Events page), ✅ drag handle, ✅ intersections |
| Edges | ✅ ★ edge label renderer (delete button), ✅ ★ reconnect edge (chatbot builder), ✅ custom edges (Components page), ✅ animating edges, ✅ floating edges, ✅ markers |
| Interaction | ✅ ★ validation (chatbot builder), ✅ ★ prevent cycles, ✅ ★ save and restore (chatbot builder), ✅ ★ undo/redo, ✅ ★ copy/paste, ✅ ★ context menu, ✅ computing flows, ✅ contextual zoom, ✅ connection events (Events page), ✅ helper lines, ✅ touch device |
| Grouping | ✅ sub-flows, dynamic grouping, selection grouping (all on the Sub-flows page) |
| Layout | ✅ ★ dagre auto-layout (also covers "horizontal"), ✅ elkjs with multiple handles, ✅ expand/collapse |
| Misc | ✅ download image (`html-to-image`) |

**Skipped** (the reactflow.dev examples that were not ported, and why):
- easy connect, simple floating edges: variants of floating edges, which has its own example.
- proximity connect: medium effort and not useful in a chatbot editor.
- shapes, rotatable node: a lot of custom-node work that shows no new library API.
- edge intersection, temporary edges, multi connection line, editable edge: niche; the editable edge is big.
- force layout (needs `d3-force`), node collisions: not needed for chatbot-style flows; add them with the layout engines later.
- whiteboard (lasso, rectangle, eraser, freehand): large and mostly app code.

Add-ons. They stay out of the core package like in React Flow; the core has no dependency on dagre or ELK:
- ✅ `@heshorg/angular-flow/layout`: `autoLayout(nodes, edges, { engine: 'dagre' | 'elk', direction })`. `@dagrejs/dagre` and `elkjs` are
  optional peer dependencies, loaded lazily through `registerLayoutEngine`.
- ✅ `@heshorg/angular-flow/history`: `withHistory(flow)`, built on the `nodes` / `edges` signals.
- ✅ Recipes (demo code, documented in the README): copy/paste, context menu, helper lines, delete middle node.
- ✅ Chatbot builder: undo/redo (Ctrl+Z, Ctrl+Y), copy/paste, node, selection and pane context menus, dagre auto-layout, and
  joining the neighbours of a deleted block.

Notes on how it differs from the plan above:
- **Engine loading.** `autoLayout` does not contain `import('@dagrejs/dagre')` itself: an app bundler would fail on a missing
  optional package. The app registers a loader (`registerLayoutEngine('dagre', () => import('@dagrejs/dagre'))`), so only
  the engines you installed are bundled, each in a lazy chunk. A per-call `load` option exists too.
- **`withHistory` is its own entry point** (`/history`, not in the core), built on the signals instead of the raw `nodeChanges` /
  `edgeChanges` outputs. It compares states, so a drag, a resize, deleting a node with its edges, or the `(delete)` +
  join-neighbours pair are one step each, and selection or measuring never are. `FlowService.ready` (new) tells it when
  `<ng-flow>` has taken over the elements, so the initial binding is not an undo step.
- **Entry points** come from the `exports` field of the library's `package.json` (the `@angular/build:library` builder does
  not read `ng-package.json`): `./layout` and `./history`.
- **Fix found on the way:** `(paneContextMenu)` also fired for right-clicks that bubbled up from a node or an edge. It now fires
  only for the empty pane, like React Flow.
- The "delete middle node" helper stays demo code (`bridgeDeletedNodes`, with specs in `shared/recipes.spec.ts`): what is right
  depends on the app (a question node with several outputs cannot be joined).
- `SOURCE_BASE_URL` in the registry is empty until the repository is public; the header then shows the file path as text.

---

## Phase 9: Quality and release (v1.0) ✅ ready to publish

Everything is in the repository; publishing, pushing and deploying are left to the maintainer (checklist in
[COMPATIBILITY.md](COMPATIBILITY.md#one-time-repository-setup-maintainers)). The first version is **1.0.0-rc.0**, published
on the `next` tag.

| Item | Work | Size |
|---|---|---|
| Unit tests | ✅ coverage reporting (`npm run test:coverage`, v8, thresholds in `angular.json`) and a per-file floor of 80% for the store, the service and the helpers (`scripts/check-coverage.mjs`). The store is at 95% statements / 97% lines / 95% functions. | M |
| Component tests | ✅ `flow.component.spec.ts` renders `<ng-flow>` with `renderFlow()` (jsdom): nodes, custom nodes, edges, handles, node and edge toolbars, resizer, background, controls, minimap, panel, viewport portal, two-way binding | M |
| E2E | ✅ Playwright against the demo (`npm run e2e`): drag, connect, box select, delete, zoom, fit view, reconnect, palette drop, undo/redo, keyboard moves, plus the zone.js build | M |
| CI | ✅ `.github/workflows/ci.yml`: build (library, demo, zone.js demo, `npm pack --dry-run`), tests with coverage, e2e, bundle size budget (`size-budget.json`), SSR smoke test, workflow lint | S |
| Docs site | ✅ the demo is the examples site; `pages.yml` builds it with a base href and deploys it to GitHub Pages. API pages are the library README and the shipped types (a generated API reference is not included) | M |
| Compatibility | ✅ peers `@angular/*` `^22.0.0`; real SSR smoke test (`ng build demo -c production,ssr` + `scripts/ssr-smoke.mjs`); zone.js and zoneless both tested; how to extend the matrix in [COMPATIBILITY.md](COMPATIBILITY.md) | S |
| Release | ✅ changesets (pre-release mode, tag `rc`), `release.yml` publishes from CI with npm provenance (`scripts/publish.mjs`), complete library `package.json` (repository, homepage, files, sideEffects, publishConfig). ⏳ left to the maintainer: check the `@heshorg` scope, create the repository, add the npm auth, `npm publish` | S |


---

## Out of scope (for now)

- React Flow Pro content: libavoid edge routing, the AI workflow builder template. These can be done later as examples.
- Server-side image rendering.
- Collaborative editing (yjs): documented as a recipe later, not part of the core.

---

## Suggested order

1. **Phase 0** (fixes + store tests): makes the base safe.
2. **Phase 1** (reconnect, selection modes, events, click to connect): the biggest visible gaps.
3. **Phase 3.3 FlowProvider** early, because the chatbot palette and inspector need it.
4. **Phase 2** (resizer, toolbars) and **Phase 8 ★ examples** in parallel, so each feature ships with an example.
5. Phases 4–7, then **Phase 9** for the 1.0 release on npm.

Roughly 6–8 weeks of work for one developer to reach 1.0 at this scope.
