# E2E tests

Playwright tests of the demo (`projects/demo`), which doubles as the examples site. The plan, the scenario IDs (`SM1`, `A1`, â€¦)
and the phasing are in [`docs/E2E-PLAN.md`](../docs/E2E-PLAN.md).

```powershell
npm run e2e                                  # every project; starts the servers itself
npx playwright test --project=chromium       # one project
npx playwright test -g "SM1 basic"           # one test
npm run e2e:ui
```

## Layout

| Path | What |
|---|---|
| `specs/` | The tests, one file per area. |
| `fixtures/test.ts` | The extended `test`: `flow`, `guard` (automatic), `ids`, `axe`. Import `test` and `expect` from here. |
| `fixtures/flow-page.ts` | `FlowPage`: locators for nodes, edges and handles, the `drag` helper, viewport readers. |
| `fixtures/routes.ts` | The 29 demo routes, the prerendered ones and the `@parity` routes. |
| `fixtures/playground.ts` | `playgroundUrl(config)` and graph builders for the hidden route `/e2e/playground`. |
| `fixtures/pointer.ts` | `TouchPointer`: finger drag (CDP `Input.dispatchTouchEvent` on Chromium, dispatched touch events on WebKit) and pinch (Chromium only). |
| `fixtures/geometry.ts` | `nodeBoxes`, `overlaps`, `allPositions`: screen boxes and flow positions of every node, and overlap detection. |
| `fixtures/journeys.ts` | Multi-step flows shared by several projects. |

## Projects and servers

All projects test **production** builds (the dev server flaked on the lazy `axe-core` import).

| Project | Build | Port | Runs |
|---|---|---|---|
| `chromium` | zoneless | 4310 | every spec except `zone.spec.ts` and `ssr.spec.ts` |
| `chromium-zone` | `-c production,zone` | 4311 | tests tagged `@parity` |
| `ssr` | `-c production,ssr` (static) | 4312 | `ssr.spec.ts` |
| `firefox` | zoneless | 4310 | everything except `@touch`, `@perf` and `@visual` |
| `webkit` | zoneless | 4310 | the same |
| `mobile-chrome` | zoneless, Pixel 7 | 4310 | `@touch` and `@smoke`, not `@desktop` |
| `mobile-safari` | zoneless, iPhone 14 | 4310 | the same |
| `perf` | zoneless | 4310 | `@perf` (`perf.spec.ts`): the scripted stress run against loose floors, one worker, nightly |
| `visual` | zoneless | 4310 | `@visual` (`visual.spec.ts`): 12 snapshots of the flow element, Chromium |

Install the engines once with `npx playwright install` (CI installs only what a job needs). `chromium` also skips `@touch`, `@perf` and `@visual`.
Firefox and WebKit run in the PR matrix only as `firefox --grep @smoke`; the whole matrix runs in `e2e-nightly.yml`.

Locally the config starts `ng serve` (and builds the SSR demo once). With `E2E_DIST=1` it serves the prebuilt
`dist/demo`, `dist/demo-zone` and `dist/demo-ssr` with `scripts/serve-dist.mjs`; CI does this so one build is shared by every shard.

## Conventions

- **Tags** go in the `tag` option: `@smoke` (PR, every browser), `@parity` (also runs on the zone.js build), `@touch` (mobile projects only), `@desktop` (excluded from the phones, e.g. tests that need the 1400 px layout); `@visual` (snapshot tests, `visual` project), `@perf` (frame-rate floors, `perf` project).
- **Engine differences:** a test that cannot pass on one engine gets `test.fixme(browserName === 'â€¦', 'reason')`, never a silent skip. Touch input comes from `fixtures/pointer.ts`.
- **Positions reach the store once per animation frame while dragging** (the library batches them). A test that reads state from a `(nodeDrag)` handler (overlap, drop target) makes a last small move after `flow.settle()`; WebKit sends the moves faster than frames.
- **Backspace in WebKit on Windows** is "history back" unless the page cancels it; the library does for its delete key.
- **No `waitForTimeout`.** Use web-first `expect`, `expect.poll` for positions, and `flow.waitViewportIdle()` after animated viewport changes.
- **Drag through `flow.drag`** (or `dragNode`, `connect`, `boxSelect`, `panBy`). It nudges past the drag threshold and then moves in small steps; a single big pointer jump is partly swallowed.
- **Compare positions with tolerances**, never exact pixels after a zoom.
- **The `guard` fixture** fails any test that logs a `pageerror`, a `console.error`, an Angular `NG0â€¦` warning or a failed same-origin request. Expected noise: `test.use({ allowConsole: [/regex/] })`.
- **Random ids** (`crypto.randomUUID`, `Math.random`) are predictable when a test asks for the `ids` fixture.
- **Selectors:** library classes (`.xy-flow__*`, `data-id`, `data-handleid`) for flow elements, `getByRole` / `getByLabel` for demo buttons and inputs, `data-testid` only where text is dynamic.

## Adding a demo route

1. Add the page to `projects/demo/src/app/examples/registry.ts` and give its `<ng-flow>` `data-testid="flow"`.
2. Add `{ path, title }` to `fixtures/routes.ts`. `SM2` fails until the two lists agree; `SM1` and `A1` then cover the new route.

## The playground route

`/e2e/playground?c=<base64url JSON>` (not in the sidebar, not prerendered) binds `<ng-flow>` inputs no example uses.
Build the URL with `playgroundUrl({ inputs, nodes, edges })`. It exposes `window.__e2e = { flow: FlowService, events }`.

## Performance (`perf`)

`stress.spec.ts` (V1–V3, ordinary tests on every engine) checks `onlyRenderVisibleElements` on the stress page. `perf.spec.ts` (V4, `@perf`)
runs `ngFlowBench.run()` and compares each scenario with a floor that is 3–5 times below what a software-rendered CI runner measures
(drag one node 15 fps, pan 10–15 fps, drag all 2 fps, updating every node under 3 s, a full re-render under 8 s). It catches a collapse, not
a drift; the real numbers are in `docs/PERFORMANCE.md`. The numbers are written to `perf-results/stress.json`; the nightly job puts them
in the job summary and keeps the file 30 days. Pull requests never run it: `npx playwright test --project=perf`.

## Visual snapshots (`visual`)

Twelve `toHaveScreenshot` comparisons of the `<ng-flow>` element (basic and components in light and dark, markers, the four theming looks,
chatbot, sub-flows, edge-label-buttons). Fixed 1400×900 viewport, `reducedMotion: reduce`, animations and caret off, `ids` fixture,
fonts and the viewport awaited, animated edges masked, `maxDiffPixelRatio: 0.01`.

Pixels differ between platforms, so **baselines are only made in the Playwright Linux image** (`mcr.microsoft.com/playwright:v1.66.0-noble`)
and live in `e2e/visual-baselines/visual/`. Outside CI the tests are skipped (with a reason) unless `PW_VISUAL=1`.

- **CI** (`e2e-visual` in `ci.yml`, `visual` in `e2e-nightly.yml`): compares when baselines exist; with none committed it creates them and uploads the `visual-baselines` artifact.
- **After an intended visual change**: run the **E2E update snapshots** workflow (`workflow_dispatch`; tick "commit" to push the PNGs to the branch), or download its `visual-baselines` artifact and commit the folder.
- **Locally with Docker** (Linux baselines):

```powershell
docker run --rm -v "${PWD}:/work" -w /work -e CI=1 -e E2E_DIST=1 mcr.microsoft.com/playwright:v1.66.0-noble npx playwright test --project=visual --update-snapshots
```

  (build the demo first: `npm run build:lib; npx ng build demo`.) On a machine without Docker, `PW_VISUAL=1 PW_VISUAL_DIR=<scratch dir> npx playwright test --project=visual --update-snapshots` checks that the tests run and are repeatable, without touching `e2e/visual-baselines`.
