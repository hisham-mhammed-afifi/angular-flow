# Compatibility

## Supported versions

| | Range | How it is checked |
|---|---|---|
| Angular (`@angular/core`, `@angular/common`) | `^22.0.0` | CI builds and tests against the version in `package-lock.json` (22.3.x) |
| Node (build and tests) | 24 | CI |
| TypeScript | the one Angular 22 requires (`~6.0`) | build |
| Browsers | evergreen (Chromium is tested) | Playwright |

`peerDependencies` of the published package: `@angular/core` and `@angular/common` `^22.0.0`; `@dagrejs/dagre` and
`elkjs` are optional peers, only for `@heshorg/angular-flow/layout`. The library imports nothing else from Angular
(no `rxjs`, no `@angular/platform-browser`).

## Zoneless and zone.js

The library never relies on zone.js, and works in both modes:

- **Zoneless** (the default in Angular 22): the unit, component and e2e tests all run this way.
- **zone.js**: `ng build demo -c production,zone` builds the demo with `main.zone.ts`
  (`provideZoneChangeDetection` and the `zone.js` polyfill). The Playwright project `zone` (`e2e/zone.spec.ts`) runs
  the drag, connect and delete flows against it and checks that `Zone` is really loaded.

Why not a unit test under zone.js: zone.js patches the globals of the whole test process, so loading it would change
how every other spec runs. The test targets in `angular.json` set `polyfills: []` on purpose, because the unit-test
builder adds `zone.js` by itself as soon as the package is installed.

## Server-side rendering

`npm run build:ssr` runs `ng build demo -c production,ssr`: it prerenders `/basic`, `/chatbot`, `/components` and
`/theming` in real Node (`@angular/ssr`, static output, no jsdom) and `scripts/ssr-smoke.mjs` checks that every page
contains the flow renderer and its nodes (and the edges on `/basic`). Pointer and keyboard listeners, the
`ResizeObserver` and `matchMedia` only start in the browser. The fast jsdom check `flow.ssr.spec.ts` stays in the unit
tests.

The demo itself had three places that read `window` or `localStorage` while rendering; they now go through
`DOCUMENT.defaultView`. Other demo pages (for example the stress test) still use browser globals in event handlers
and are not prerendered.

## Extending the Angular matrix

When Angular 23 ships:

1. Widen the peers in `projects/hesh/angular-flow/package.json` to `"^22.0.0 || ^23.0.0"` (for `@angular/core` and
   `@angular/common`). Only widen after the matrix below is green.
2. Turn the `build` and `test` jobs of `.github/workflows/ci.yml` into a matrix over the Angular version:

   ```yaml
   strategy:
     fail-fast: false
     matrix:
       angular: ['22', '23']
   steps:
     # ... checkout, setup-node, npm ci
     - name: Use Angular ${{ matrix.angular }}
       run: >
         npm install --no-save
         @angular/core@${{ matrix.angular }} @angular/common@${{ matrix.angular }}
         @angular/compiler@${{ matrix.angular }} @angular/compiler-cli@${{ matrix.angular }}
         @angular/platform-browser@${{ matrix.angular }} @angular/platform-server@${{ matrix.angular }}
         @angular/router@${{ matrix.angular }} @angular/build@${{ matrix.angular }} @angular/cli@${{ matrix.angular }}
   ```

3. Keep e2e and SSR on the newest version only: they test the demo, not the Angular range.
4. Add a changeset (`minor`) that mentions the new supported version.

## One-time repository setup (maintainers)

1. npm: the `@heshorg` scope must belong to your user or organization (`npm org ls heshorg`, or create it on npmjs.com).
2. GitHub: create the repository, replace the placeholders (`GITHUB_OWNER`, `REPO_NAME`, `<AUTHOR>`, see the list in
   the release notes) and push `main`.
3. Settings > Pages > Source: **GitHub Actions** (for `pages.yml`).
4. npm authentication for `release.yml`: configure a **trusted publisher** for `@heshorg/angular-flow` on npmjs.com
   (repository, workflow `release.yml`), or add a granular automation token as the repository secret `NPM_TOKEN`.
5. Settings > Actions > General > Workflow permissions: allow GitHub Actions to create pull requests (changesets).
