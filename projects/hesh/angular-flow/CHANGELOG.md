# @heshorg/angular-flow

## 1.0.0-rc.1

### Patch Changes

- Add the repository, homepage and bugs links to the package metadata, so the npm page links to the GitHub repository. No code changes: the fixes listed in the first release candidate (node click slop, MiniMap template click, Backspace in WebKit) were already included in `1.0.0-rc.0`.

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
