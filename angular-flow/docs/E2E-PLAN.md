# E2E test plan: @heshorg/angular-flow and its examples site

## Context

`@heshorg/angular-flow` 1.0.0-rc.0 has finished roadmap phases 0–9 and has 226 Vitest specs, but only **16 Playwright tests**. They cover the basic page, the chatbot palette and history, three keyboard cases, one reconnect, and one zone.js run, all in Chromium only.

Many features have no browser-level check at all:
- The example routes beyond `/basic`, `/chatbot` and `/events`. There are 29 routes; 26 have no test.
- Firefox and WebKit, touch, `colorMode="system"`, SSR hydration, and axe on production builds.
- Layout and history, `onlyRenderVisibleElements`, sub-flows, resizer and toolbars, the MiniMap, and context menus.

This plan defines:
- a complete e2e suite: a coverage map, scenarios, fixtures, a browser matrix, CI and phasing
- small demo changes that make the suite stable and able to reach library inputs no demo page uses

It is a planning document. No test code is written here.

Facts this plan builds on:
- Playwright 1.66. Today it runs `ng serve -c production` on port 4310 (zoneless) and `-c production,zone` on 4311.
- The demo has 29 lazy routes, one per `PAGES` entry in `projects/demo/src/app/examples/registry.ts`. The sidebar is rendered only at widths of 1200px and up.
- 4 routes are prerendered (`basic`, `chatbot`, `components`, `theming`; SSR output is `outputMode: static` in `dist/demo-ssr/browser`).
- axe is loaded only in dev mode (`main.ts`), so production builds have no `window.axe`.
- Existing `data-testid`s exist only on `/hooks` (`node-count`, `viewport`, `shift`, `selected-data`, `overlap`, `log`) and `/two-flows` (`flow-a`, `flow-b`).
- Random ids come from `crypto.randomUUID` (chatbot, copy/paste, context menu, sub-flows) and `Math.random` (undo-redo "Add node").
- The stress page exposes `window.ngFlowBench` / `ngFlowBenchResults`.
- localStorage keys are `demo-color-mode` and `ng-flow-chatbot-saved`. Playwright gives each test a fresh context, so they start clean.
- Known drag issue: one large pointer jump is partly swallowed by the drag threshold. Drags need many small steps.

---

## 1. Coverage map

Legend:
- ✅ covered by the existing 16 tests
- 🆕 new e2e test
- 🧪 better left to unit or component tests (already there, or to be added there)
- `PG` = the new e2e playground route (§3.3)

### Library features

| Feature (roadmap / README) | Route(s) | E2E | Unit / component instead |
|---|---|---|---|
| Pan (drag, scroll), zoom (wheel, controls, dblclick), fit view | basic, hooks, PG | ✅ zoom, fit after pan · 🆕 pan by drag, `panOnScroll`, `zoomOnDoubleClick`, `panOnDrag=false`, Space-to-pan | 🧪 viewport math |
| `minZoom` / `maxZoom` / `translateExtent` / `defaultViewport` | contextual-zoom (max 3), components (min 0.2), PG | 🆕 clamp tests | |
| `[(viewport)]` model, `(viewportChange)` | events (reset button), hooks | 🆕 | |
| Node drag, `dragHandle`, `nodrag`, snap to grid, `nodeExtent`, `nodesDraggable=false` | basic, drag-handle, PG | ✅ drag · 🆕 the rest | |
| Multi-select (Ctrl+click toggle), box select, `selectionOnDrag`, `selectionMode` full/partial, NodesSelection drag | basic, events | ✅ Shift box · 🆕 the rest | 🧪 `getNodesInside` |
| Handles: drag to connect, drop on pane, `isValidConnection`, `connectionMode`, `connectionRadius`, connection-line types | basic, chatbot, prevent-cycles, PG | ✅ connect, pane drop · 🆕 validation, radius, loose mode | 🧪 `XYHandle.isValid` |
| Click to connect (`connectOnClick`) | events, touch-device | 🆕 | |
| Connection limit (`injectNodeConnections`) | events (`limited`) | 🆕 | 🧪 helper signal |
| Custom connection line template | events (custom line on) | 🆕 checks the dashed red path while dragging | |
| Edges: select, delete, `elevateEdgesOnSelect` | basic | ✅ select+delete · 🆕 elevation z-order | |
| Edge reconnection (source/target), drop-on-pane delete | events, chatbot | ✅ target end · 🆕 source end, invalid restore, pane delete | |
| Edge labels, label bg / padding, `edgeLabelsAboveNodes`, edge-label buttons | components, edge-label-buttons | 🆕 | 🧪 style mapping |
| Edge toolbar, node toolbar (single and multi-node, position and align) | components, chatbot | 🆕 | 🧪 transforms |
| `simplebezier`, `pathOptions`, step, smoothstep, straight | components, basic | 🆕 type classes and a non-empty path; visual snapshot | 🧪 path `d` strings |
| Markers (Arrow, ArrowClosed, color, start+end, size) | markers | 🆕 `marker-end` / `marker-start` refs resolve to `<marker>`; visual | |
| Animated edges, `animateMotion` | basic, animating-edges | 🆕 `.animated` class only (smoke) | |
| NodeResizer and NodeResizeControl (min/max, `keepAspectRatio`, `shouldResize`, group child) | components, chatbot sub-dialog, sub-flows | 🆕 | 🧪 `XYResizer` |
| Delete: keys, `deletable:false`, connected edges, `beforeDelete` veto, `(delete)` bridging, middleware veto | basic, chatbot, events (confirm), delete-middle-node, hooks (`locked`) | ✅ keys, start not deletable · 🆕 the rest | |
| Full event set (node, edge and pane mouse/context events; move; selection) | events chips | 🆕 one "every chip lights" journey | |
| Controls (zoom, fit, lock/interactive, custom button) | basic, components | ✅ zoom, fit · 🆕 lock, custom button, `fitViewOptions` | |
| MiniMap (click, node click, pan, zoom, `inversePan`, custom node template, classes) | components, basic, stress | 🆕 | |
| Background (variants, layered `id`, offset, `patternClassName`) | basic, components, theming | 🆕 DOM pattern count and ids; visual | |
| Panel, ViewportPortal | components | 🆕 the portal moves with pan and zoom | |
| `FlowService` API (`fitView` options, `setCenter`, `toObject`, `getIntersectingNodes`) | hooks, intersections, chatbot | 🆕 through the UI buttons | 🧪 every method |
| Signal helpers (`injectViewport`, `injectKeyPress`, `injectNodesData`, …) | hooks, computing-flows, contextual-zoom | 🆕 through visible output | 🧪 individually |
| `ngFlowProvider` outside the flow | chatbot palette and inspector, hooks sidebar | 🆕 implied by the palette and inspector tests | 🧪 |
| Template node and edge types; uncontrolled mode; change middleware | hooks | 🆕 smoke and `locked` veto | 🧪 |
| Sub-flows: `parentId`, `extent:'parent'`, `expandParent`, `changeParentNode`, dynamic and selection grouping, `zIndexMode` | sub-flows, chatbot `collect-email`, copy-paste group | 🆕 | 🧪 order independence, `adoptUserNodes` |
| Keyboard a11y: Tab, Enter/Space, Escape, arrows ±Shift, live region, `autoPanOnNodeFocus`, selection-box arrows, two-flows key isolation | basic, two-flows, chatbot, PG | ✅ Enter+arrows, Escape, Tab · 🆕 the rest | 🧪 `moveSelectedNodes` math, `ariaLabelConfig` merge |
| axe (no serious or critical issues) | all 29 routes | 🆕 | |
| `colorMode` light, dark and system (live), demo theme switcher, CSS layers win | theming, basic, top bar | 🆕 | 🧪 `resolveColorMode` |
| Stylesheets `base.css` / `xy-theme.css` | theming looks | 🆕 smoke and visual | |
| `onlyRenderVisibleElements` | stress | 🆕 | 🧪 visibility math |
| Performance floor | stress (`ngFlowBench`) | 🆕 nightly only | |
| `/layout` dagre and ELK, expand/collapse | dagre, elk, expand-collapse, chatbot auto-layout | 🆕 | 🧪 layout output shape |
| `/history` undo/redo (drag, connect, delete, add, resize, paste) | undo-redo, chatbot | ✅ palette add, drag (chatbot) · 🆕 connect, delete, resize, paste, debounce, redo cleared | 🧪 state diffing |
| Recipes: copy/paste, context menu, helper lines, delete middle node | example routes, chatbot | 🆕 | 🧪 `bridgeDeletedNodes` (exists) |
| Save/restore (`toObject`), Export JSON | chatbot | 🆕 including a reload | |
| Download image | download-image | 🆕 `download` event, PNG magic bytes | |
| SSR prerender and hydration | basic, chatbot, components, theming | 🆕 in a browser (Node markers are already checked by `ssr-smoke.mjs`) | 🧪 `flow.ssr.spec.ts` |
| zone.js parity | all | ✅ one test · 🆕 `@parity` subset | |
| Touch: tap-to-connect, touch drag, pinch | touch-device, basic | 🆕 | |
| `process` shim, bundle size, package contents | n/a | no e2e | existing CI jobs |

### Demo routes (all 29 get a 🆕 smoke test and a 🆕 axe test)

| Route | Behaviour e2e beyond the smoke test |
|---|---|
| `chatbot` | ✅ 3 · 🆕 about 18 (§2.12, §2.13) |
| `basic` | ✅ 8 · 🆕 pan, lock, MiniMap |
| `components`, `events`, `hooks`, `two-flows`, `theming`, `stress`, `sub-flows` | 🆕 (§2) |
| `nodes/*` (4), `edges/*` (4), `interaction/*` (8), `layout/*` (3), `misc/download-image` | 🆕 at least one behaviour test each (§2.14) |

---

## 2. Scenarios

Each line reads: **ID** route — steps → assertions. Tags in brackets drive project selection:
- `@smoke`: PR, every browser
- `@parity`: also runs on zone.js
- `@touch`: mobile projects
- `@visual`: snapshot tests
- `@perf`: nightly

### 2.1 Canvas

- **C1** `basic` [@parity] — drag the empty pane 120,80 in 12 steps → viewport x and y change by about 120,80 (±2); no node becomes selected.
- **C2** `basic` — wheel −300 ×3 at the pane centre → zoom increases, and the flow point under the cursor stays put (±3 px, via `flowToScreen`).
- **C3** `contextual-zoom` — wheel in 20× → zoom ≤ 3 (`maxZoom`).
- **C3b** `components` — wheel out 20× → zoom ≥ 0.2 (`minZoom`).
- **C4** `PG translateExtent=[[0,0],[800,600]]` — pan far past the extent → the viewport is clamped; the extent corner stays inside the pane.
- **C5** `PG defaultViewport={x:50,y:20,zoom:1.5}`, no `fitView` → the initial transform equals it.
- **C6** `PG panOnScroll` — wheel → pans and does not zoom.
  - `zoomOnDoubleClick=false` → a double-click leaves the zoom unchanged.
  - With the default → a double-click zooms in.
- **C7** `PG panOnDrag=false` — a pane drag does not move the viewport.
- **C8** `events` (selectionOnDrag on) — hold Space and drag the pane → it pans (`panActivationKeyCode`).
- **C9** `hooks` — "Center (ease-out)" → after the viewport is idle, `[data-testid=viewport]` reads zoom 1.50.
  - "Fit selected" with nothing selected → the log says "select nodes first".
- **C10** `events` — pan, then "reset" → the transform is `matrix(1,0,0,1,0,0)`; the viewport text updates (`[(viewport)]` model).

### 2.2 Nodes

- **N1** `basic` ✅ drag.
- **N2** `drag-handle` — drag the node body → it does not move.
  - Drag `.drag-handle` → it moves.
  - Type in `input.nodrag` → the text changes and the node does not move.
- **N3** `PG snapToGrid snapGrid=[25,25]` — drag 37,12 → the position is a multiple of 25.
- **N4** `PG nodeExtent=[[0,0],[500,300]]` — drag past the edge → the position is clamped.
- **N5** `basic` [@parity] — Ctrl+click 2 and then 3 → both are selected. Ctrl+click 2 again → it is deselected (roadmap 0.4).
- **N6** `basic` — select 2 and 3 with a box, drag `.xy-flow__nodesselection-rect` → both nodes move by the same delta.
- **N7** `components` — select `group`, drag the bottom-right resize handle +80,+60 → the size grows.
  - Shrink below 100×40 → clamped to the minimum.
  - Children stay inside the group.
- **N8** `components` — drag the `aspect` "⤡" control → the width/height ratio stays at 1 (±1 px); the width is clamped to 80–300.
- **N9** `components` — select `toolbar-node` → its toolbar is visible.
  - Change the "Toolbar position" select to bottom → the toolbar's top is below the node's bottom.
  - Zoom in → the toolbar does not scale (its height is unchanged).
- **N10** `components` — the multi-node toolbar is visible below `multi-a` and `multi-b`. Untick "multi-node toolbar" → it is hidden.
- **N11** `chatbot` — select `welcome` → the node toolbar shows "Duplicate" and "Delete".
  - Duplicate → one more node, and the stats show +1.
  - Selecting `start` → no Delete button.
- **N12** `update-node` — type a label → the node text updates.
  - Set the color → the node background changes.
  - "Hide it" → the node is hidden and its edges are gone.
- **N13** `intersections` — drag node 0 onto node 1 in steps → node 1 has `.overlap` mid-drag; the class is removed after release.
- **N14** `PG nodesDraggable=false` — dragging does nothing. `elementsSelectable=false` — a click selects nothing.

### 2.3 Handles and connecting

- **H1** `basic` ✅ connect, ✅ pane drop.
- **H2** `events` [@parity] — click a source handle of `a`, then the target handle of `c` → a new edge `a→c`; the log shows `clickConnectStart` and `clickConnectEnd`.
- **H3** `events` — `limited` already has 1 input. Drag from `c` to `limited` → no new edge. Delete `e-b-limited` and try again → the edge is created; the node text shows "(1/1)".
- **H4** `prevent-cycles` — connect C→A → refused (edge count unchanged). D→A → created.
- **H5** `chatbot` — connect `menu` handle `orders` (already used) to `pricing-msg` → refused (one link per source handle). A self-loop is refused.
- **H6** `chatbot` — drag from `pricing-msg` out to empty canvas → a new node "New message" plus an edge (count +1/+1); the event log updates.
- **H7** `events` — mid-drag (mouse down, move in steps, no release): `.xy-flow__connection path` has stroke `#f43f5e` and a dash. Release.
- **H8** `PG connectionRadius=60` — release 40 px away from the target handle → it connects.
  - With `connectionRadius=5` → it does not connect.
- **H9** `PG connectionMode=loose` — target→target connects. In strict mode it does not.
- **H10** `touch-device` — tap handle, then handle (mouse click in desktop projects, tap in mobile ones) → an edge.

### 2.4 Edges

- **E1** `basic` ✅ select/delete.
- **E2** `basic` — select `e3-4` → the edge's z-index is raised above the nodes (`elevateEdgesOnSelect`).
- **E3** `events` — drag `.xy-flow__edgeupdater-source` of `e-a-b` to the source handle of `c` → the edge is now `c→b`.
- **E4** `events` — drop an updater on a non-connectable spot → the original edge is restored, with the same id.
- **E5** `chatbot` — drag the target end of `e-menu-pricing` onto the pane → the edge is deleted and the log says "Link deleted".
- **E6** `components` — labels "simplebezier", "borderRadius 20" and "curvature 0.8" are visible; `simple` has an `xy-flow__edge-simplebezier` class (or the equivalent type class) and a non-empty `d`.
- **E7** `components` — toggle "edge labels above nodes" → the labels move into the label layer above the nodes (parent changes; the stacking check uses `elementFromPoint` on an overlap).
- **E8** `components` — select `toolbar-edge` → the edge toolbar is visible. Click "Clicked 0×" twice → "Clicked 2×". Deselect → hidden.
- **E9** `edge-label-buttons` — click "×" (Delete edge) on `e1-2` → the edge is gone and the nodes are kept.
- **E10** `markers` — for each edge, `marker-end` (and `marker-start` on `e-d`) is `url(#id)` and that `<marker>` exists; the marker of `e-c` has fill `#e11d48`. [@visual crop]
- **E11** `floating-edges` — drag node 2 around node 1 → the edge path endpoints change sides (the `d` start point moves).

### 2.5 Selection modes, the selection box and deletion

- **S1** `basic` ✅ Shift box.
- **S2** `events` — enable selectionOnDrag → a plain pane drag draws a selection box and selects nodes.
- **S3** `events` — a box that covers half of `b`:
  - partial mode → `b` is selected
  - full mode (untick "partial") → `b` is not selected
- **S4** `basic` — select 2 and 3, press Arrow → both move; the selection rect follows.
- **S5** `events` "confirm before delete": select `b` and press Delete.
  - Dismiss the dialog → `b` stays.
  - Accept → `b` and its edges are removed; the log shows `nodesDelete`, `edgesDelete` and `delete`.
- **S6** `hooks` — select `locked` and press Delete → it stays (middleware veto). Delete `n2` → removed; `node-count` −1.
- **S7** `delete-middle-node` — select `n2` and press Backspace → `n2` is gone and `e-n1-n3` exists; the status reads "Joined n1 → n3".
- **S8** `chatbot` — delete `welcome` → `start` and `menu` are bridged (an edge from start to menu); the log says "joined 1 link(s)".
- **S9** `PG deleteKeyCode="x"` — Delete does nothing; `x` deletes.
- **S10** `two-flows` — hover flow A, select `a2`, press Delete → `a2` is gone and flow B is unchanged (`b2` stays).

### 2.6 Plugins

- **P1** `basic` ✅ zoom in/out, ✅ fit.
- **P2** `basic` — the lock button (`.xy-flow__controls-interactive`) → node drag and connect are disabled; arrow keys don't move. Unlock → restored.
- **P3** `components` — the custom "1:1" button (aria-label "1:1 reset zoom") → the stats read "custom button". Fit → "fit view", and the viewport animates (`fitViewOptions.duration` 400; wait until idle).
- **P4** `components` — click the empty minimap area → stats "minimap click at X, Y". Click the minimap node of `aspect` (a circle, custom template) → "minimap node aspect".
- **P5** `basic` / `stress` — the minimap has as many nodes as the flow; the `mini-toolbar` class is on the toolbar node's item (`components`).
- **P6** `PG minimap pannable zoomable` — drag inside the minimap → the main viewport pans in the opposite direction; with `inversePan` → the same direction. Wheel on the minimap → zoom changes.
- **P7** `components` — two background patterns with ids containing `fine` and `coarse`; the coarse pattern has class `coarse-lines`. `basic`: the lines variant. [@visual]
- **P8** `components` — the viewport-portal `.annotation` keeps the same flow position: after a pan of +100 px its screen position also moves +100 px; after zoom ×2 its offset to the node scales.

### 2.7 Sub-flows and grouping

- **G1** `sub-flows` — drag `item-1` far outside `inner` → it is clamped inside `inner` (`extent:'parent'`).
- **G2** `sub-flows` — drag `grower` past the right edge of `outer` → `outer` gets wider (`expandParent`).
- **G3** `sub-flows` — drag `outer` → `inner`, `item-1` and `item-2` move by the same delta; edge `e1` follows.
- **G4** `sub-flows` — drag `free-1` over `empty` → `empty` has `drop-target` mid-drag. Release → the message is "free-1 moved into empty", and dragging `empty` now moves `free-1`.
- **G5** `sub-flows` — drag it back out → "free-1 moved out of its group".
- **G6** `sub-flows` — box-select `free-2` and `free-3`, then "Group selection (2)" → a new `group-*` node contains both; "Ungroup" → they are top level again with absolute positions unchanged (±1).
- **G7** `sub-flows` — `zIndexMode` select → auto: the selected child renders above the sibling group (via `elementFromPoint`).
- **G8** `chatbot` — drag `welcome` into `collect-email` → it becomes a child (moves with its parent). Resize `collect-email` → min 300×140.
- **G9** `copy-paste` — select `group`, Ctrl+C, Ctrl+V → +3 nodes (group plus 2 children) and +1 edge; the pasted children are inside the pasted group.

### 2.8 Keyboard and a11y

- **K1–K3** ✅ (Enter+arrows+Shift, Escape, Tab).
- **K4** `basic` — after an arrow move, the `[aria-live]` region text matches `/Moved selected node right.*x: \d+, y: \d+/`.
- **K5** `basic` — Space on a focused node selects it. Tab to an edge, then Enter → the edge is selected; Delete → it is removed.
- **K6** `PG` large flow, zoomed in on node A — Tab to an off-screen node → the viewport pans so that node is inside the pane (`autoPanOnNodeFocus`). With `autoPanOnNodeFocus=false` → no pan.
- **K7** `basic` — box-select, then focus `.xy-flow__nodesselection-rect` → arrows move the whole selection.
- **K8** `chatbot` — keyboard-only journey:
  - Tab to the "💬 Send message" palette button and press Enter → a new node exists, is selected and has focus.
  - Inspector "Text" input: type → the node text and ariaLabel update.
  - "Export JSON" → the dialog has focus; Escape closes it and focus returns to the button.
- **K9** `chatbot` — the context menu by keyboard: open it (right-click), ArrowDown moves the focus, Escape closes it.
- **K10** `two-flows` — focus `a1` in flow A and press ArrowRight → only flow A changes.
- **K11** `PG disableKeyboardA11y` — arrows do not move the node; the live region is absent.
- **K12** Inputs inside nodes: in `computing-flows`, type in the value input and press Backspace → the node is not deleted and the sum updates (3+4 → 13 after typing 9 into `a`).
- **A1** every route [@smoke, Chromium] — inject `axe-core/axe.min.js` with `page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })`. This uses the existing dependency; nothing new is installed.
  - Run on `.example-body` and the shell.
  - Assert no violations with impact `serious` or `critical`.
  - Rules are kept on; a per-route allowlist exists only with a linked issue.
- **A2** the same axe check in dark mode on `basic`, `chatbot` and `theming` (colour contrast).
- **A3** `basic` — labelled controls (`getByRole('button', { name: /zoom in/i })`), the minimap `aria-label`, nodes with `role=group`, and the `aria-describedby` descriptions exist.

### 2.9 Theming and colorMode

- **T1** top bar `dark` → `<html>` has `demo-dark`, and `<ng-flow>` has class `dark` with `color-scheme: dark`. Reload → still dark (localStorage).
- **T2** `system` + `page.emulateMedia({ colorScheme: 'dark' })` → `.dark`. Switch the emulation to light without a reload → `.light` (live update).
- **T3** `theming` — click each Look (Default, xy-theme.css, Utility classes, Turbo flow) → the flow is re-created and nodes render.
  - Turbo: `.turbo-flow.dark`, `t1`–`t4`, and the gradient `url(#turbo-…)` resolves; the minimap is absent.
  - xy-theme: the injected `<style>` exists. [@visual, one per look in light and dark]
- **T4** CSS layers: on `theming` Utility look, the node's computed `border-radius` equals the utility value, not the library default (unlayered app styles win).
- **T5** `chatbot` — the "🌙 Dark" toggle has `aria-pressed` and flips the flow class.

### 2.10 onlyRenderVisibleElements and stress

- **V1** `stress` [PR smoke] — load 1000 nodes and enable onlyRenderVisibleElements.
  - Zoom in at the top-left (wheel) → DOM `.xy-flow__node` count is greater than 0 and less than 300; the minimap still has 1000 items.
  - Pan right → a different set of ids is rendered.
- **V2** `stress` — with the option on, `ngFlowBench.selectAll()` then Delete → all nodes are removed from the data (MiniMap count 0); no console errors.
- **V3** `stress` — switching between 500, 1000 and 2000 → the counts match (all rendered with the option off, after `fitView`).
- **V4** `stress` [@perf nightly, Chromium] — `await page.evaluate(() => ngFlowBench.run())` → every result's fps is at or above a **loose floor of 15**.
  - Write the numbers to the job summary and keep them as an artifact for trends.
  - A PR never fails on fps.

### 2.11 Layout and history

- **L1** `dagre` — wait for the positions to change from (0,0) and the viewport to be idle → node 0 is above node 1 (TB).
  - "Horizontal (LR)" → node 0 is left of node 1.
  - "Bottom to top" and "Right to left" → reversed.
- **L2** `elk` — "Layout with ports" → nodes don't overlap (no pairwise bbox intersection). "without ports" → the positions change.
- **L3** `expand-collapse` — click `menu` "▾" → descendants are hidden (count drops) and the label shows "▸"; click again → restored.
- **L4** `chatbot` — "Auto-layout" → positions change and no nodes overlap; Undo → the positions are restored.
- **U1** `undo-redo` [@parity] — connect 2→3, then Ctrl+Z → the edge is gone; Ctrl+Y → back.
- **U2** `undo-redo` — delete node 2 (with edge `e1-2`) → one undo restores both (one step).
- **U3** `undo-redo` — drag node 1 in 15 steps → exactly one undo returns it (the whole drag is one step); selecting nodes adds no step (Undo stays disabled after a click).
- **U4** `undo-redo` — "Add node" twice, undo once, then add again → Redo is disabled (the redo stack is cleared). Deterministic `Math.random` (§3.4).
- **U5** `chatbot` — resize `collect-email`, then undo → the size is restored.
- **U6** `chatbot` — paste, then undo → the pasted nodes are removed.

### 2.12 Copy/paste, context menu, save/restore

- **X1** `copy-paste` — box-select `a` and `b`, Ctrl+C, Ctrl+V → +2 nodes, +1 edge (only the edges between them), placed at an offset.
  - Ctrl+V again → the offset grows.
  - "Cut" removes the originals; "Paste" restores copies.
- **X2** `chatbot` — select `start` and press Ctrl+C → Paste stays disabled / nothing is pasted ("start cannot be copied").
- **X3** `context-menu` — right-click node 1 → `role=menu` with "Duplicate" and "Delete".
  - Duplicate → +1 node.
  - Right-click the edge `e1-2` → "Animate" → the edge gets the `animated` class; the label flips to "Stop animation".
  - Right-click the pane → "Add node here" → node 4 appears near the click point (flow-to-screen check ±20 px).
  - "Fit view" works.
  - A click on the pane closes the menu.
- **X4** `chatbot` — the pane menu "Paste here" is disabled until something is copied; after a copy it pastes at the click point.
  - The selection menu offers Copy / Cut / Delete.
  - A node menu on `start` has Duplicate and Copy disabled.
- **R1** `chatbot` — "Save", then move a node and delete another, then "Restore" → the positions and count match the saved state; the viewport is restored after the 300 ms animation.
- **R2** `chatbot` — Save, then reload → "Restore" is enabled (localStorage) and restoring works.
- **R3** `chatbot` — "Export JSON" → the dialog `pre` parses as JSON with `nodes`, `edges` and `viewport`, and the node count equals the canvas count.

### 2.13 Chatbot showcase extras

- **B1** the question node "+ Add button" → a new source handle appears; the stats are unchanged.
- **B2** the inspector shows "Select a single block…" with 0 or 2 selected; with 1 selected it shows "<type> · <id>" and the matching fields (Condition for `vip`, URL for `orders-api`).
- **B3** palette click vs drag both add a node; `.palette__count` updates.

### 2.14 Example-page behaviour, one each, not covered above

- **computing-flows** — set `a` to 10 → Sum is 14. Connect `c`→`sum` → "Sum of 3 input(s)" and 19.
- **contextual-zoom** — zoom < 0.7 shows `.zoom-node__dot`; zoom 1.0 shows the title; zoom ≥ 1.4 shows the details `<p>`.
- **helper-lines** — drag node 1 close to node 0's x position in steps → `.helper-line--v` is visible mid-drag. Release → x equals node 0's x (snapped).
- **animating-edges** — edge `e1-2` contains `animateMotion`; edge `e1-3` has `.animated`.
- **download-image** — `waitForEvent('download')` on "Download PNG" → the file is named `flow.png` and starts with the PNG magic bytes; the button returns from "Rendering…".
- **hooks** — the Shift key → `[data-testid=shift]` reads "Shift is down".
  - Drag `n2` over `n3` → `overlap` reads "n3".
  - Change the color input → `selected-data` JSON updates.
  - "toObject(): N" shows 4.

### 2.15 Smoke per route [@smoke]

- **SM1** For each of the 29 routes:
  - go to it and wait for ready (nodes initialized, viewport idle)
  - at least 1 node visible
  - the header `<strong>` equals the entry title
  - no `pageerror`, no `console.error`, and no failed same-origin request (fixture)
- **SM2** Sidebar crawl: at 1400 px, gather `nav.sidebar a:not(.alias)` hrefs → exactly the 29 expected paths. This catches a registry entry with no test.
  - Alias links navigate to their owner page.
  - At 1000 px the menu button toggles the sidebar.
- **SM3** Unknown route `/nope` → redirect to `/chatbot`.

### 2.16 SSR and zone.js parity

- **SSR1** Serve `dist/demo-ssr/browser` statically. For each of the 4 prerendered routes:
  1. Fetch the raw HTML with JS disabled (`javaScriptEnabled: false` context) → `.xy-flow__node` elements exist in the HTML.
  2. Load with JS → no hydration errors or warnings (console messages matching `NG0\d{3}` fail the test), with the same node count.
  3. Drag a node and connect → it works after hydration.
- **SSR2** `theming` with `colorMode` system, SSR HTML, and an emulated dark scheme → no light flash: the first paint already has the dark background (screenshot of the first frame, or a computed style before hydration).
- **Z1** The zone project runs every test tagged `@parity` (about 25: C1, N5, H2, U1, S10, K4, SM1 for 6 key routes, the dragConnectDelete journey, …). It also keeps the `window.Zone` check from today's `zone.spec.ts`.

### 2.17 Touch and mobile

These run in the mobile projects (`Pixel 7` Chromium and `iPhone 14` WebKit, `hasTouch`, `isMobile`).

- **M1** `touch-device` [@touch] — `locator.tap()` a handle on node 1, then on node 2 → an edge exists (click-to-connect).
- **M2** `basic` — touch-drag a node:
  - Chromium: CDP `Input.dispatchTouchEvent` with 12 moves.
  - WebKit: `dispatchEvent` with PointerEvent `pointerType: 'touch'`.
  - → the node moves.
- **M3** `basic` — a one-finger pane drag pans.
- **M4** `basic` [Chromium only, CDP] — a two-finger pinch spread → zoom increases.
- **M5** at 390 px the sidebar is collapsed and the menu button opens it; the flow fills the width; the controls are reachable (not covered: `elementFromPoint` is the control).
- **M6** `chatbot` on mobile — tap a palette item → the node is added (the palette click path, since drag-and-drop with `dataTransfer` is not used on touch).

### 2.18 Visual snapshots [@visual]

Worth it, but kept small: about 12 snapshots, Chromium only, run in the official Playwright Linux container so fonts are the same everywhere.

- **Snapshots:** basic light and dark, components (labels, simplebezier, toolbars, backgrounds), markers, theming × 4 looks, chatbot (initial), sub-flows, edge-label-buttons.
- **Keeping them stable:**
  - `animations: 'disabled'`, and `caret: 'hide'`
  - mask animated edges and the stress FPS text
  - fixed viewport of 1400×900
  - deterministic ids
  - wait for viewport idle, then `document.fonts.ready`
  - `maxDiffPixelRatio: 0.01`
  - screenshot the `ng-flow` element, not the whole page
- **Updating:** a `workflow_dispatch` job "update snapshots" runs `--update-snapshots` in the container and uploads the PNGs. Locally on Windows, the visual tests are skipped unless `PW_VISUAL=1`, and are run through `docker run mcr.microsoft.com/playwright:v1.66.0-noble`.

---

## 3. Test architecture

### 3.1 Layout

```
e2e/
  fixtures/
    test.ts         // the extended `test`: flow, guard (auto), ids, axe
    flow-page.ts    // the FlowPage page object
    pointer.ts      // drag / touch / pinch helpers (CDP for Chromium touch)
    routes.ts       // the 29 expected routes, plus the prerendered and @parity lists
    playground.ts   // builds PG URLs from { inputs, nodes, edges }
  specs/            // canvas, nodes, connect, edges, selection, plugins, subflows,
                    // keyboard, a11y, theming, perf, layout-history, clipboard-menu,
                    // chatbot, examples, smoke, ssr, touch, visual
  helpers.ts        // kept as a thin re-export during the migration, then removed
  README.md         // conventions: tags, no waitForTimeout, how to add a route
```

The existing 5 specs move into `specs/` unchanged at first, and are then refactored onto the fixtures (batch 0).

### 3.2 FlowPage (fixture `flow`)

`new FlowPage(page, root = page.locator('ng-flow').first())`. Use a root of `getByTestId('flow-a')` for two-flows.

| Group | Members |
|---|---|
| Navigation | `goto(route)`, `ready()`: first node visible, all `.xy-flow__node` have measured sizes, and the viewport is idle (the transform is the same on 3 consecutive rAFs) |
| Locators | `node(id)`, `edge(id)`, `edgePath(id)`, `handle(nodeId, 'source' \| 'target', handleId?)` (`[data-handleid]`), `edgeUpdater(id, 'source' \| 'target')`, `nodes`, `edges`, `minimapNodes`, `selectionRect`, `liveRegion`, `controls.{zoomIn, zoomOut, fit, lock}` |
| Reading | `viewport()` (DOM transform, as today), `nodePosition(id)` (flow coords), `nodeBox(id)`, `flowToScreen(p)` / `screenToFlow(p)` (pane box plus transform), `waitViewportIdle()` |
| Pointer | `drag(from, to, { steps = 16, modifiers, button })`: mouse down, a first 3 px nudge to cross the drag threshold, then N steps. This fixes the known "big jump swallowed" issue in one place. Also `dragNode(id, dx, dy)`, `dragBy(locator, dx, dy)`, `connect(src, tgt, { srcHandle, tgtHandle })`, `clickConnect(...)`, `boxSelect(rect, { modifier = 'Shift' })`, `panBy(dx, dy)`, `wheelZoom(deltaY, at?)`, `contextMenu(target)` |
| Events | `log()`: reads `ol.log` on `/events`; `pg.events()` on the playground |

The viewport is read from the DOM by default, which is the same in all builds. On the playground, `window.__e2e.flow` (its `FlowService`) gives exact values when needed: `getViewport()`, `getNodes()`, `toObject()`.

### 3.3 Demo changes proposed (small, demo only, no library change)

1. **E2E playground route** `projects/demo/src/app/e2e/playground-page.ts`, route `e2e/playground`.
   - Added in `app.routes.ts` outside `PAGES`, so it has no sidebar link and no prerender.
   - Reads `?c=<base64url JSON>` with `{ inputs, nodes, edges, plugins }` and binds every `<ng-flow>` input from it.
   - Covers the inputs no demo page uses: `snapToGrid`, `nodeExtent`, `translateExtent`, `defaultViewport`, `panOnScroll`, `panOnDrag`, `zoomOnDoubleClick`, `nodesDraggable`, `elementsSelectable`, `connectionMode`, `connectionRadius`, `deleteKeyCode`, `autoPanOnNodeFocus`, `disableKeyboardA11y`, `edgesReconnectable`, and the minimap `pannable` / `zoomable` / `inversePan`.
   - Exposes `window.__e2e = { flow: FlowService, events: [] }`, with every output pushed as `{ name, detail }`.
   - About 120 lines.
2. **`data-testid`s**, only where text is dynamic and roles don't fit:
   - chatbot: `toolbar-stats`, `event-log`, `palette-count`, `canvas` (on `main.canvas`), `inspector-hint`
   - stress: `stress-fps`, `stress-panel`
   - sub-flows: `subflows-message`
   - delete-middle-node: `status`
   - computing-flows: `sum-total`
   - components: `last-event`
   - every page: `data-testid="flow"` on its main `<ng-flow>` (two-flows keeps `flow-a` / `flow-b`)

   Library classes (`.xy-flow__*`, `data-id`, `data-handleid`) stay the selectors for flow elements. They are public API and mirror React Flow. Buttons and inputs in the demo use `getByRole` / `getByLabel`, since they are already labelled.

### 3.4 Fixtures

- **`guard` (auto):**
  - collects `pageerror`, `console.error`, `console.warn` matching `/NG0\d+/`, and failed same-origin requests (`requestfailed`, plus responses ≥ 400)
  - fails the test in teardown and lists them
  - per-test opt-out with `test.use({ allowConsole: [/regex/] })`, for example the dialog-dismissed path
- **`ids` (opt-in):** `page.addInitScript` replaces `crypto.randomUUID` with a counter (`00000000-0000-4000-8000-00000000000N`) and `Math.random` with a seeded PRNG. Pasted, dropped and grouped ids become predictable, and the visual tests become stable.
- **`axe`:** `await axe.check(scope?)` injects `axe.min.js` from `node_modules/axe-core` and returns serious and critical violations, formatted.
- **Test data:** use the demo's own initial graphs (ids in §2) as the source of truth. Playground graphs are small builders in `playground.ts` (`chain(n)`, `grid(cols, rows)`, `twoNodes()`). Do not keep fixture JSON files.
- **Storage:** fresh contexts already clear localStorage. R2 reloads in the same context on purpose. Theme tests set `demo-color-mode` through `addInitScript` when they need a start state.

### 3.5 Serving

- Add `scripts/serve-dist.mjs`: a tiny Node static server with SPA fallback to `index.html`. It needs no new dependency.
- `playwright.config.ts` picks the server:
  - **`E2E_DIST=1` (CI):** serve the prebuilt `dist/demo/browser` (4310), `dist/demo-zone/browser` (4311) and `dist/demo-ssr/browser` (4312).
  - **Otherwise (local):** keep `ng serve -c production…` as today.
- One build in CI is shared by every shard and browser. This also removes the dev-server lazy-chunk flake for good.

---

## 4. Browser and project matrix

| Project | Browser / device | Build | Tests | Est. time* | PR | Nightly |
|---|---|---|---|---|---|---|
| `chromium` | Desktop Chrome 1400×900 | zoneless | all except @perf, @visual, @touch-only | about 6 min → 2 shards × 3–4 min | ✅ | ✅ |
| `chromium-zone` | Desktop Chrome | zone | @parity (about 25) | 1.5 min | ✅ | full suite |
| `ssr` | Desktop Chrome | ssr static | SSR1–2 (about 10) | 1 min | ✅ | ✅ |
| `mobile-chrome` | Pixel 7, touch | zoneless | @touch plus @smoke (about 40) | 2 min | ✅ | ✅ |
| `visual` | Chromium in the Playwright container | zoneless | @visual (about 12) | 2 min (plus container pull) | ✅ (own job) | ✅ |
| `firefox` | Desktop Firefox | zoneless | all except @perf, @visual, @touch | about 8 min (2 shards) | @smoke only (about 35, 2 min) | ✅ full |
| `webkit` | Desktop Safari | zoneless | the same | about 9 min (2 shards) | ❌ | ✅ full |
| `mobile-safari` | iPhone 14, touch | zoneless | @touch plus @smoke | 3 min | ❌ | ✅ |
| `perf` | Chromium, 1 worker | zoneless | @perf | 3–5 min | ❌ | ✅ |

\* Based on about 240 tests averaging 3 s each in Chromium, Firefox about 1.3× and WebKit about 1.5×, with 2 workers on a standard 4-vCPU GitHub runner. The demo build is about 2 min, once, shared through an artifact.

- **PR wall time:** about 8–10 min (build, then the parallel jobs).
- **Nightly:** about 15 min wall time, `schedule: cron '0 3 * * *'` plus `workflow_dispatch`.
- **Browser-specific skips:** CDP touch and pinch in Chromium only; `test.fixme` with an issue link for known engine differences. Never a silent skip.

---

## 5. Flakiness strategy and CI changes

**Writing rules** (enforced in review, and through ESLint `playwright/no-wait-for-timeout` if eslint-plugin-playwright is added later):
- No `waitForTimeout`. Use web-first `expect`, `expect.poll` for positions, and `flow.waitViewportIdle()` after any animated viewport call (fitView 300–800 ms, layout, restore).
- Every drag goes through `flow.drag` (nudge plus at least 16 steps). Connect and reconnect use at least 20 steps.
- Compare positions with tolerances (`toBeCloseTo(v, 0)` or ±2 px). Never assert exact pixels after zoom.
- Assert on counts and `data-id` patterns for random ids, or use the `ids` fixture.
- Lazy chunks (dagre, ELK, html-to-image): wait for the observable result (positions changed, download event), never for time.
- Continuous animations (animated edges, `animateMotion`, the stress rAF loop) are never screenshotted unmasked. Use `reducedMotion: 'reduce'` in the visual project only.

**Playwright config:**
- `retries: CI ? 2 : 0`
- `trace: 'on-first-retry'`, `video: 'retain-on-failure'`, `screenshot: 'only-on-failure'`
- `expect.timeout` 7 s, test timeout 30 s (perf 120 s)
- `reporter`: `blob` in CI (merged), `list` locally
- Nightly adds `--fail-on-flaky-tests`, so tests that only pass on retry show up as failures there, while PRs stay green.

**`ci.yml` changes:**
1. The `build` job also builds `demo` (production), `demo -c production,zone` and `demo -c production,ssr`, and uploads `demo-dist` (`dist/demo*`).
2. The `e2e` job uses a matrix `{ project, shard }`: `chromium 1/2`, `chromium 2/2`, `chromium-zone`, `ssr`, `mobile-chrome`, `firefox --grep @smoke`.
   - `needs: build`; downloads `demo-dist`; `E2E_DIST=1`.
   - Caches `~/.cache/ms-playwright`, keyed by the Playwright version.
   - Installs only the browser it needs (`npx playwright install --with-deps chromium`).
3. `e2e-visual` runs in `container: mcr.microsoft.com/playwright:v1.66.0-noble`.
4. `e2e-report` (`if: always()`) merges the blob reports into one HTML report artifact, plus a job summary with a flaky list.
5. Artifacts on failure: traces, videos and screenshots (`test-results/`), kept 7 days; perf JSON kept 30 days.
6. A new `e2e-nightly.yml`: the full matrix (firefox and webkit with 2 shards each, mobile-safari, chromium-zone full, perf). If it fails, it opens or updates a GitHub issue (`actions/github-script`).

**Quarantine:** a test that fails twice in a nightly week gets the `@flaky` tag. It is excluded from PR runs (`--grep-invert @flaky`), runs nightly, and needs an issue. Review the list each week.

---

## 6. Phasing

| Batch | Content | New tests | Effort |
|---|---|---|---|
| **0. Foundation** ✅ done | fixtures (`FlowPage`, guard, ids, axe), `serve-dist.mjs`, config projects and tags, move and refactor the 16 tests onto the fixtures, demo `data-testid`s, CI build artifact and sharding, `e2e/README.md` | 0 (16 refactored) | 2 days |
| **1. Breadth** ✅ done | SM1–3 (29 + 3), A1–A3 (29 + 4), SSR1–2, Z1 tagging | about 70 (mostly parameterized) | 1.5 days |
| **2. Core interaction** ✅ done | the E2E playground route; canvas C*, nodes N*, connect H*, edges E*, selection and delete S* | about 50 | 3.5 days |
| **3. Components and plugins** ✅ done | resizer and toolbars (N7–N11), plugins P*, sub-flows G*, viewport portal | about 25 | 2 days |
| **4. Keyboard, a11y, theming** ✅ done | K4–K12, T1–T5, two-flows | about 20 | 1.5 days |
| **5. Showcase and recipes** ✅ done | chatbot B*, X*, R*, layout L*, history U*, examples §2.14 | about 35 | 3 days |
| **6. Matrix** ✅ done | the firefox, webkit and mobile projects, touch M1–M6, fixing or `fixme`-ing engine differences, `e2e-nightly.yml` | about 10, plus the existing suite on 3 more engines | 2–3 days (plus any library bugs found) |
| **7. Perf and visual** ✅ done | V1–V4, visual snapshots (about 12), the container job, the snapshot-update workflow | about 18 | 1.5 days |
| **Total** | | **about 230 new, about 245 overall** | **about 17–18 days** |

Batches 0 and 1 give the largest gain for the least work, because every route gets a smoke test and an axe check. Do them before the 1.0.0 release. Batches 2–5 can be split between people once batch 0 lands, because the specs are separate files. Batch 6 is where engine bugs are likely to show up, so leave buffer time.

---

## Implementation status

Batches 0–7 are implemented (batches 4–5 are "5–6" and the matrix is "7" if you count from 1). The playground route (§3.3 item 1) came with batches 0–1; batches 2 and 3 use it for the C*, N*, H*, E* and S* scenarios. Batches 2–3 add 86 tests (181 in total on `chromium`; flake gate `--repeat-each=5` passes, 825 runs).

**Deviations from this plan:**
- **Projects are named `chromium`, `chromium-zone` and `ssr`** (§4 names), not `zoneless` / `zone`. `firefox`, `webkit`, `mobile-chrome` and `mobile-safari` came with batch 6; `perf` and `visual` came with batch 7.
- **`testDir` is `e2e/specs`**, and the 5 old specs moved there. `helpers.ts` is gone (migration finished), not kept as a re-export. `fixtures/pointer.ts` (touch and pinch helpers) came with batch 6.
- **SSR1 step 1 uses `request.get` instead of a JS-disabled browser context.** It reads the same raw prerendered HTML. After hydration the node count must equal the prerendered one.
- **SSR2 checks the final state, not the first paint.** The demo has no pre-hydration theme script, so the prerendered page can't be dark before hydration; the test asserts that `system` + dark OS gives `.dark` after hydration and flips to `.light` live. A "no flash" test needs a demo change (inline script or cookie) and is left open.
- **Local `npm run e2e` builds the SSR demo** (`ng build demo -c production,ssr`) before serving it. `ng serve` can't serve the static SSR output.
- **Real demo accessibility problems were fixed** so A1/A2 can run with every rule on and no allowlist: low text contrast in the demo chrome (`.topbar__sub`, alias links, header source, dark sidebar headings), and a mangled dark-mode CSS rule in `projects/demo/src/styles.css` (it applied button styling to the example header, and an unscoped `.topbar__sub` colour overrode light mode). Demo CSS only.
- **The `stress` axe test uses `test.slow()`**: axe on 1000 nodes takes about 25 s.
- **`@parity` is set with the `tag` option**, not in the title.
- **CI:** the `build` job also builds the SSR demo and uploads `demo-dist`; `e2e` is a matrix (`chromium` 2 shards, `chromium-zone`, `ssr`) that downloads it with `E2E_DIST=1`; `e2e-report` merges the blob reports. The `e2e-visual` job came with batch 7. The browser cache, the `mobile-chrome` and `firefox --grep @smoke` jobs and `e2e-nightly.yml` came with batch 6. Not run remotely.

**Batches 2–3: deviations and findings**
- **H9 connects source → source**, not target → target. In loose mode `@xyflow/system` resolves a null handle id to the first of `[...source, ...target]`, so a drag from an unnamed target handle starts at the source (upstream behaviour).
- **N7 asserts the minimum as bounded by the children** (`extent: 'parent'` children stop a group from shrinking); the 100×40 minimum is covered by G10 on a childless group (120×80 there, `GroupBox` minimum).
- **P4 is split.** The empty-area minimap click is checked on the components page; a node click through the custom minimap template is covered by a unit spec (`minimap-node-click.spec.ts`), not e2e, because the page's `last-event` text batches both events. No playground input was added for it.
- **P2 re-fits the view after unlocking.** While locked, a drag on a handle or node pans the viewport (a node isn't draggable then and has no `nopan`), which pushed node 3 out of view. Matches React Flow; not treated as a bug.
- **New helpers:** `FlowPage.edgePoint`/`clickEdge`, `settle()` (two frames), `emptyPoint()` (hit-tested free pane point, the default start of `panBy`); `playgroundEvents/Nodes/Edges` in `fixtures/playground.ts`.
- **G8 (chatbot) and G9 (copy-paste)** use the `/chatbot` and `/interaction/copy-paste` routes. G10 was added (childless group minimum).
- **Library bugs found and fixed, each with a unit spec:**
  1. Node click at a fractional pointer position (zoomed / high-DPI) counted as a drag, so the node wasn't selected: the click slop was `> 1`, now `CLICK_SLOP = 2` (`node-click.spec.ts`).
  2. A custom `ngFlowMiniMapNode` template never fired `(nodeClick)`: the template branch now has the click handler (`minimap-node-click.spec.ts`).
- **Demo fixes:** chatbot `onConnectEnd` no longer adds a block when the drop landed on a handle that refused the connection; sub-flows `onDragStop` cleared the `drop-target` highlight on the signal while `changeParent` wrote the flow's stale copy back, so the highlight stayed after a drop (now cleared via `flow.setNodes` before `changeParent`).
- **No `fixme`s.**

**Batches 4–5: deviations and findings**
- **Test counts:** batch 4 adds 17 tests (K4–K12 except the existing K1–K3, T1–T5, three two-flows tests; K10 and K4 are `@parity`). Batch 5 adds 28 (L1–L4, U1–U7, X1–X5, R1–R3, B1–B3, six §2.14 example tests), fewer than the plan's "about 35" because the plan's count included scenarios that earlier batches already cover (S7, S8, N11, N12, G9). 229 tests run in total across the three projects (210 on `chromium`; flake gate `--repeat-each=5`, 1050 runs, passes).
- **K5 and K6 and K12** use the existing keyboard behaviour as is. K6 uses the playground with a 4-node chain 1200 px apart.
- **T3 checks xy-theme.css through the CSS variable `--xy-theme-primary`** on `:root` (absent before the look is picked), not an injected `<style>` text, because the component stylesheet lives in a cascade layer.
- **T2 uses `emulateMedia`** to flip the OS scheme without reloading.
- **Two-flows tests** use a `FlowPage` whose root is the `flow-a` / `flow-b` wrapper, so the colour class is read from the inner `ng-flow`.
- **X1's "Cut" step cuts the pasted (selected) pair** rather than the originals, because the pasted selection rectangle covers the originals. **X2 and X4 reach the `start` block with the keyboard or after a pan**: at the default fit it sits under the palette.
- **U5 resizes from the bottom-left grip** (the right side of `collect-email` is under the inspector at 1400 px).
- **R3 needed a demo change:** the chatbot "Export JSON" did not include the viewport; it now does (`flow.getViewport()`).
- **New fixture:** `fixtures/geometry.ts` (`nodeBoxes`, `overlaps`, `allPositions`) for the layout and restore checks.
- **Library bugs:** none found in these batches. Two patch changesets were added for the two fixes of the previous batch (`quiet-clicks-count.md`, `minimap-template-click.md`).
- **No `fixme`s.**

**Batch 6 (matrix): deviations and findings**
- **Counts:** `chromium` 210, `chromium-zone` 14, `ssr` 5, `webkit` 210, `mobile-chrome` 66 (29 SM1, 3 SM2/SM3, 29 A1, 5 touch), `mobile-safari` 66 (M4 is skipped there). Six touch tests (M1–M6) are new; `@touch` tests do not run on the desktop projects, so `chromium` stays at 210. SM2 "the sidebar lists exactly the 29 routes" is tagged `@desktop` (a phone has no sidebar at load) and is excluded from the phones.
- **Firefox cannot run on the Windows machine this was built on** (`firefox.exe` fails to start with "side-by-side configuration is incorrect": the browser build needs a runtime this machine lacks). The project is defined, the tests are listed (210), and the CI jobs exist, but **Firefox was not run**. First nightly (or `workflow_dispatch`) needs to be checked and any difference triaged. WebKit (Playwright's Windows build, WebKit 27.2) does run locally.
- **Touch input.** Chromium uses CDP `Input.dispatchTouchEvent` (drag and pinch). WebKit has no such protocol and the library listens to **touch events** (d3-drag, d3-zoom), not pointer events, so `TouchPointer` dispatches touch events (plain `Event`s that carry `touches` / `targetTouches` / `changedTouches`; WebKit's `Touch` and `TouchEvent` constructors are illegal) on the element under the finger instead of the `PointerEvent`s of §2.17. Pinch (M4) is Chromium only and shows as skipped on `mobile-safari`. M2 allows for the browser's touch slop (the node ends a little short of the finger).
- **The phones run `@touch` and `@smoke`** (so also the 29 axe tests, at the phone viewport), not only about 40 tests.
- **Library bug found and fixed (WebKit):** Backspace is "history back" in WebKit on Windows, so deleting a selected node with Backspace left the page (`about:blank`). A delete key that deletes now calls `preventDefault()` (`flow.component.spec.ts`, changeset `backspace-no-history-back.md`). Real Safari does not navigate on Backspace, so this mostly matters for that WebKit build.
- **Demo fix:** the chatbot palette drag lost its custom MIME type between `dragstart` and `drop` in WebKit; the item now also sets `text/plain` and the drop reads either.
- **Test fixes for engine timing, not weakened:** while a node is dragged the library applies positions once per animation frame, and `(nodeDrag)` handlers that read the flow (overlap, drop target) see the last frame. Chromium paces the moves so the last one lands; WebKit delivers all moves before the next frame. N13, the `hooks` overlap and G4 now make a last small move after `flow.settle()`. X1 waited for the edge count after the second paste before reading it (a race that only WebKit lost).
- **Load flakes:** with the default worker count (half the cores) a few WebKit tests fail once per run (R1, X3, …); with `--workers=4` the runs were clean. CI uses 2 workers and 2 retries.
- **No `fixme`s.**

**Batch 7 (perf and visual): deviations and findings**
- **Counts:** 3 new ordinary tests (V1–V3 in `stress.spec.ts`, so also on `webkit` and `firefox`), 1 `@perf` test (V4, `perf` project), 12 `@visual` tests (`visual` project). `chromium` now has 213 tests; `chromium` also skips `@perf` and `@visual`.
- **V4 has per-scenario floors, not one floor of 15 fps.** Dragging all 1000 nodes is 7–10 fps by design (docs/PERFORMANCE.md), so a single 15 would always fail. Floors: drag one node 15 fps, pan 10 (fit-view zoom) and 15 (zoom 1), drag all 2 fps, update all nodes ≤ 3 s, full re-render ≤ 8 s; measured locally 60 / 54 / 60 / 10 fps and 91 ms / 352 ms. The numbers go to `perf-results/stress.json`, the job summary of `e2e-nightly.yml` and a 30-day artifact. A PR never runs `perf`.
- **V1 zooms at the top centre**, not the top-left: the stats panel covers that corner and swallows the wheel. **V2 blurs the focused checkbox** before pressing Delete (the key is ignored while an input has focus, upstream behaviour).
- **Visual baselines are not committed.** Docker Desktop is installed on the build machine but its engine was not running, so the Linux image could not be used, and Windows baselines are not valid CI baselines. Instead `e2e-visual` (`ci.yml`) and `visual` (`e2e-nightly.yml`) run in `mcr.microsoft.com/playwright:v1.66.0-noble`; with no PNG in `e2e/visual-baselines/visual/` they create the baselines (`--update-snapshots=missing`) and upload them as the `visual-baselines` artifact, otherwise they compare. **To do once: run the new `e2e-update-snapshots.yml` (or take the artifact of the first CI run) and commit `e2e/visual-baselines/`.** Until then the visual job cannot fail on pixels.
- **`snapshotPathTemplate`** is `e2e/visual-baselines/{projectName}/{arg}{ext}` (platform-independent, since only Linux makes them); `PW_VISUAL_DIR` redirects it. Outside CI the visual tests are skipped with a reason unless `PW_VISUAL=1`. With a scratch `PW_VISUAL_DIR` on Windows all 12 passed against their own baselines, twice in a row (`--repeat-each=2`), which shows the stabilisation works; that says nothing about Linux pixels.
- **Snapshot list (12):** basic light and dark, components light and dark, markers, theming Default / xy-theme.css / Utility classes / Turbo flow, chatbot initial, sub-flows, edge-label-buttons. Animated edges and `animateMotion` elements are masked.
- **New workflow `e2e-update-snapshots.yml`** (`workflow_dispatch`, optional "commit" input): regenerates the baselines in the image, re-runs the project to prove they are stable, uploads them and can push them to the branch.
- **Not run remotely:** none of the workflows ran on GitHub; the YAML parses (checked with the `yaml` package; `actionlint` is not installed here, the `workflows` CI job runs it).
- **No `fixme`s and no library bugs found in this batch.**

## Verification (of the suite, once implemented)

- `npm run e2e` locally (ng serve path) passes; `E2E_DIST=1 npx playwright test` against built dists passes.
- `npx playwright test --project=chromium --repeat-each=5 --workers=4` has no failures. This is the flake gate, run for each new batch.
- Spot-check the guard fixture: temporarily throw in a demo page and confirm SM1 fails.
- In CI: the PR run is green within about 10 min, the merged HTML report is uploaded, and a manually dispatched nightly passes on Firefox and WebKit, or lists `fixme`s with issues.

## Deliverable of this session

This file. Nothing is committed and no test code is written yet.
