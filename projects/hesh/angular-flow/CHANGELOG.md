# @heshorg/angular-flow

## 1.0.0-rc.1

### Patch Changes

- a140c53: A delete key that removes the selection now cancels its default action. Backspace is "history back" in some browsers (WebKit on Windows), which left the page when a selected node was deleted with it.
- 5143d22: Fix `(nodeClick)` of `<ng-flow-minimap>` not firing when a custom `ngFlowMiniMapNode` template is used.
- 5143d22: Fix a node click being treated as a drag when the pointer moves by a sub-pixel amount (zoomed or high-DPI screens): the click slop is now 2 px, so the node is selected and `(nodeClick)` fires.

## 1.0.0-rc.0

First release candidate: React Flow 13 for Angular, built on `@xyflow/system`.

- Nodes, edges, handles, selection (click, box, multi), drag, connect, click-to-connect and reconnect.
- Sub-flows with parent/child nodes, `extent: 'parent'` and grouping.
- Components: background, controls, minimap, panel, node resizer, node and edge toolbars, viewport portal.
- `FlowService`, `ngFlowProvider` and the signal helpers (`injectNodes`, `injectViewport`, ...).
- `@heshorg/angular-flow/history`: undo and redo. `@heshorg/angular-flow/layout`: auto layout with dagre or ELK.
- Keyboard and screen reader support, light / dark color mode and CSS variable theming.
- Viewport culling and batched measuring for large graphs.
- Signals, standalone components, OnPush. Works zoneless and with zone.js, and renders on the server.

Later releases are written by [changesets](https://github.com/changesets/changesets).
