# @heshorg/angular-flow

Node-based editors and interactive diagrams for Angular, with a React Flow-style API built on `@xyflow/system`.

The package documentation (install, quick start, API) is in [projects/angular-flow/README.md](projects/angular-flow/README.md),
which is also the page shown on npm.

## Working on the library

| Command | What it does |
|---|---|
| `npm ci` | installs the dependencies |
| `npm run build:lib` | generates the stylesheets and builds the library into `dist/angular-flow` |
| `npm run test:lib` | runs the unit and component tests |
| `npm run test:coverage` | the same, with coverage and the 80% floor on the store |
| `npm run check:size` | checks the bundle sizes against `size-budget.json` |
| `npm run changeset` | records a change for the changelog and the next version |

## Releasing

Releases use changesets (see `.changeset/`). To publish by hand:

```
npm run build:lib
npm publish dist/angular-flow --tag next --provenance=false
```

The `release.yml` workflow can do this from GitHub instead, with npm provenance.
