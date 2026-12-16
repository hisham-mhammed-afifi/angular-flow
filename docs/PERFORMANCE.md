# Performance (Phase 7)

How the numbers were measured, what they were before Phase 7, and what they are now.

## Method

- Page: the demo's **Stress** page (`/stress`). A grid of default nodes, each with an edge to its left neighbour (1,000 nodes → 968 edges), with Background, Controls and MiniMap. `fitView` on load.
- Scripted run (`projects/demo/src/app/stress/bench.ts`, button **Run benchmark** or `await window.ngFlowBench.run()`):
  - **drag 1 node**: synthetic `mousedown` on the rendered node nearest the pane center, then 120 `mousemove` events, one per animation frame, then `mouseup`.
  - **drag all selected**: the same with all nodes selected, so every node moves.
  - **pan (fit-view zoom / zoom 1)**: `setViewport` once per frame for 120 frames.
  - **update all nodes**: replace every node object (new position) and wait for two frames. Reported as the time of the pass.
  - **full re-render**: replace all nodes with new ids (all wrappers destroyed and created), time until the second frame.
  - Frame times come from `requestAnimationFrame` deltas: average fps, 95th percentile frame time.
- Build: **production** (`ng serve demo --configuration production`), the browser's page visible, nothing else running.
- Machine: Windows 11, headless Chromium started by the Playwright MCP, **software rendering (no GPU)**, 929 x 861 pane. Frames snap to 16.7 ms steps, so numbers are coarse (33.4 ms = 30 fps). A real browser with GPU raster will be faster, in particular for the native part of drag-all (layout and paint). Treat the numbers as a before/after comparison on the same machine, not as absolute figures.
- "Before" is the commit before Phase 7 (`084c32e`) with only the Stress page added. "After" is Phase 7. 1,000 nodes: median of 3 runs (the single runs are listed). 500 and 2,000 nodes: one run.

## Results

### 1,000 nodes (median of 3 runs)

| Scenario | Before | After | After, `onlyRenderVisibleElements` |
|---|---|---|---|
| drag 1 node | 9.2 fps (p95 150 ms) [9.2 / 8.8 / 9.5] | **50.7 fps** (p95 33 ms) [33.5 / 50.7 / 55] | 50.7 fps (p95 33 ms) |
| drag all (1,000 selected) | 2.4 fps (p95 500 ms) | 7.2 fps (p95 167 ms) | 7.6 fps |
| pan, fit-view zoom | 14.2 fps | 52.2 fps | 46.5 fps |
| pan, zoom 1 | 24 fps (p95 67 ms) | 60 fps | 60 fps |
| update all nodes (one pass) | 347 ms | 163 ms | 33 ms |
| full re-render (new ids) | 1,851 ms | 532 ms | 339 ms |

### 500 and 2,000 nodes (one run)

| Scenario | 500 before | 500 after | 500 visible | 2,000 before | 2,000 after | 2,000 visible |
|---|---|---|---|---|---|---|
| drag 1 node | 19 fps | 42.6 fps | 45 fps | 5 fps | 12.1 fps | 11.8 fps |
| drag all | 5.3 fps | 5.5 fps | 5.5 fps | 1.3 fps | 1.3 fps | 1.4 fps |
| pan, fit-view zoom | 26.8 fps | 31.2 fps | 29.8 fps | 9.1 fps | 9.3 fps | 8.8 fps |
| pan, zoom 1 | 49.3 fps | 59.5 fps | 60 fps | 13.4 fps | 18.7 fps | **59.5 fps** |
| update all nodes | 163 ms | 165 ms | 33 ms | 669 ms | 735 ms | 93 ms |
| full re-render | 794 ms | 716 ms | 469 ms | 3,206 ms | 3,089 ms | 1,851 ms |

("visible" = `onlyRenderVisibleElements` on.)

### Reading the numbers

- **Target (1,000 nodes drag at 60 fps)**: dragging **one** node is at about 50 fps average with a 33 ms p95 (one dropped frame in three on this software-rendered machine; the best run was 55 fps). Dragging **all 1,000 nodes at once is not at 60 fps** (7 fps). In that case every frame writes 1,000 transforms and 968 edge paths, and the CPU profile is dominated by the browser's style, layout and paint (`getBoundingClientRect` forced by d3-drag's pointer read, `setAttribute` of edge paths). That cost scales with the number of moving elements and is the same in React Flow.
- **`onlyRenderVisibleElements` helps when you are zoomed in**, where it renders only what is on screen: 2,000 nodes at zoom 1 pan at 59.5 fps instead of 18.7. When the whole flow is in view (fit-view zoom) every node is visible, so it changes nothing there. It also makes updates of all nodes and new-id renders cheaper, because the off-screen wrappers do not exist.
- At 2,000 nodes with everything in view, one-node drag is still only 12 fps. Use `onlyRenderVisibleElements` and zoom in, or fewer nodes.

## What changed

1. **Wrapper host state by effect** (biggest win). The host bindings of the node and edge wrappers (class, attributes, styles) ran for all wrappers whenever the `@for` view was checked, so dragging one node re-evaluated about 2,000 sets of bindings per frame. They are now a `hostState` computed per wrapper and applied from an effect that writes only what changed (`host-state.ts`).
2. **Stable edge objects.** `FlowStore.renderedEdges` caches each `RenderedEdge` by the identity of the edge and of its two internal nodes (plus the connection mode, z-index mode and z values). An edge not connected to a changed node keeps its object, so its wrapper's `rendered` input does not change and `getEdgePosition` is not called again.
3. **Per-frame drag batching.** XYDrag's per-pointer-move `updateNodePositions` goes through `queueNodePositions`: while dragging, one update per animation frame with the latest positions. The end of a drag (or a cancel) is applied right away.
4. **MiniMap item cache.** Items are reused per node while the node object and the appearance inputs are unchanged (not when a function input is used, because it may read other signals).
5. **Measuring.** `requestNodeUpdate` re-observes the element instead of reading layout in a frame callback, and the first measurement of a new wrapper is not requested twice. Reports of a size the node already has (and with known handles) are skipped.
6. **`onlyRenderVisibleElements`**: `FlowStore.visibleNodes` and `visibleEdges` (`getNodesInside`, `isEdgeVisible`), with arrays that keep their identity while the visible set does not change.

## Open

- 60 fps for dragging all nodes of a 1,000-node flow is not reached. Ideas for later: draw edges on one shared `<svg>` instead of one per edge, or an optional canvas/WebGL edge layer; skipping `d3-drag`'s `getBoundingClientRect` would need a change in `@xyflow/system`.
- The numbers come from one software-rendered machine. Re-run `/stress` on your target hardware.
