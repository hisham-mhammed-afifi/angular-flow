# E2E tests

Playwright tests of the demo (`projects/demo`), which doubles as the examples site. The plan, the scenario IDs (`SM1`, `A1`, …)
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
| `fixtures/geometry.ts` | `nodeBoxes`, `overlaps`, `allPositions`: screen boxes and flow positions of every node, and overlap detection. |
| `fixtures/journeys.ts` | Multi-step flows shared by several projects. |

## Projects and servers

All projects test **production** builds (the dev server flaked on the lazy `axe-core` import).

| Project | Build | Port | Runs |
|---|---|---|---|
| `chromium` | zoneless | 4310 | every spec except `zone.spec.ts` and `ssr.spec.ts` |
| `chromium-zone` | `-c production,zone` | 4311 | tests tagged `@parity` |
| `ssr` | `-c production,ssr` (static) | 4312 | `ssr.spec.ts` |

Locally the config starts `ng serve` (and builds the SSR demo once). With `E2E_DIST=1` it serves the prebuilt
`dist/demo`, `dist/demo-zone` and `dist/demo-ssr` with `scripts/serve-dist.mjs`; CI does this so one build is shared by every shard.

## Conventions

- **Tags** go in the `tag` option: `@smoke` (PR, every browser), `@parity` (also runs on the zone.js build), later `@touch`, `@visual`, `@perf`.
- **No `waitForTimeout`.** Use web-first `expect`, `expect.poll` for positions, and `flow.waitViewportIdle()` after animated viewport changes.
- **Drag through `flow.drag`** (or `dragNode`, `connect`, `boxSelect`, `panBy`). It nudges past the drag threshold and then moves in small steps; a single big pointer jump is partly swallowed.
- **Compare positions with tolerances**, never exact pixels after a zoom.
- **The `guard` fixture** fails any test that logs a `pageerror`, a `console.error`, an Angular `NG0…` warning or a failed same-origin request. Expected noise: `test.use({ allowConsole: [/regex/] })`.
- **Random ids** (`crypto.randomUUID`, `Math.random`) are predictable when a test asks for the `ids` fixture.
- **Selectors:** library classes (`.xy-flow__*`, `data-id`, `data-handleid`) for flow elements, `getByRole` / `getByLabel` for demo buttons and inputs, `data-testid` only where text is dynamic.

## Adding a demo route

1. Add the page to `projects/demo/src/app/examples/registry.ts` and give its `<ng-flow>` `data-testid="flow"`.
2. Add `{ path, title }` to `fixtures/routes.ts`. `SM2` fails until the two lists agree; `SM1` and `A1` then cover the new route.

## The playground route

`/e2e/playground?c=<base64url JSON>` (not in the sidebar, not prerendered) binds `<ng-flow>` inputs no example uses.
Build the URL with `playgroundUrl({ inputs, nodes, edges })`. It exposes `window.__e2e = { flow: FlowService, events }`.
