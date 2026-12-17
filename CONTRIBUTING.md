# Contributing

Thanks for helping with `@heshorg/angular-flow`.

## Setup

Node 24 and npm 11 (see `packageManager` in `package.json`).

```powershell
npm ci
npx playwright install chromium    # once, for the e2e tests
npm start                          # examples site on http://localhost:4200
```

## Layout

- `projects/hesh/angular-flow`: the library. `src/lib` is the main entry point; `layout` and `history` are secondary
  entry points declared in the `exports` of its `package.json`.
- `projects/demo`: the examples site. Every feature should have an example there.
- `e2e`: Playwright tests that drive the demo in Chromium.

## Tests

| Command | Runs |
|---|---|
| `npm run test:lib` | library unit and component tests (Vitest, jsdom) |
| `npm run test:coverage` | the same, with coverage. Fails under the global thresholds in `angular.json` and when `flow-store.ts`, `flow.service.ts` or `utils.ts` drop under 80% (`scripts/check-coverage.mjs`) |
| `npx ng test demo --watch=false` | the demo's tests |
| `npm run e2e` | Playwright: starts `ng serve` twice (zoneless on port 4310, zone.js on 4311), or reuses servers that already run |
| `npm run build:ssr` | prerenders a few demo pages in Node and checks the HTML |
| `npm run check:size` | gzipped size of the library bundles against `size-budget.json` (run `npm run build:lib` first) |

How to write tests:

- Store, service and helpers: `createTestFlow()` from `src/lib/testing/test-props.ts` builds a `FlowStore` and
  `FlowService` without a component. Prefer it to rendering.
- Components: render a small host component that contains `<ng-flow>` and use `renderFlow()` from `src/lib/testing/dom.ts`.
  jsdom has no layout, so it gives the nodes their handle bounds by hand. Check classes, attributes and text in the DOM.
- Behaviour that needs a real pointer or layout (drag, connect, box select, zoom, drag and drop) belongs in `e2e`.
- Tests run zoneless. Do not add `zone.js` to the `polyfills` of the test targets: the unit-test builder would load it
  for every spec. The zone.js check is the `zone` Playwright project.

## Code

- Standalone components, `ChangeDetectionStrategy.OnPush`, signals (`input()`, `output()`, `computed()`), no `NgModule`.
- Nothing may touch `window`, `document` or `ResizeObserver` while rendering on the server: wait for
  `afterNextRender` or check `isPlatformBrowser`. `npm run build:ssr` catches regressions on the demo pages.
- Format with Prettier (`npx prettier --write <files>`).

## Changesets and releases

Every pull request that changes the behaviour of the package adds a changeset:

```powershell
npm run changeset
```

When changes reach `main`, the **Release** workflow opens a "Version Packages" pull request that bumps the version and
writes `CHANGELOG.md`. Merging it publishes the package from CI with npm provenance (`scripts/publish.mjs`).
Pre-releases (`1.0.0-rc.N`) go to the `next` dist-tag; see `.changeset/README.md` for leaving pre-release mode.

Maintainers: the one-time setup (npm scope, trusted publishing or the `NPM_TOKEN` secret, GitHub Pages) is listed in
`docs/COMPATIBILITY.md` and the release notes of the first release.

## Commits

One topic per commit, an imperative subject ("Add phase 9: quality and release"). Roadmap items are ticked in
`docs/ROADMAP.md` in the commit that finishes them.
