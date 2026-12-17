# angular-packages

The workspace of **[`@heshorg/angular-flow`](projects/hesh/angular-flow/README.md)**: node-based editors and interactive
diagrams for Angular, with a React Flow 13 style API. It wraps [`@xyflow/system`](https://www.npmjs.com/package/@xyflow/system)
(the core of React Flow and Svelte Flow) and uses signals, standalone components, OnPush and works zoneless.

## Install

```bash
npm install @heshorg/angular-flow          # 1.0.0-rc.*: use @heshorg/angular-flow@next until 1.0.0
```

Add the stylesheet to `angular.json`:

```json
"styles": ["node_modules/@heshorg/angular-flow/styles/style.css", "src/styles.css"]
```

## Quick start

```ts
import { Component, signal } from '@angular/core';
import { FlowComponent, BackgroundComponent, ControlsComponent, type Node, type Edge } from '@heshorg/angular-flow';

@Component({
  selector: 'app-root',
  imports: [FlowComponent, BackgroundComponent, ControlsComponent],
  template: `
    <div style="height: 100vh">
      <ng-flow [(nodes)]="nodes" [(edges)]="edges" fitView>
        <ng-flow-background />
        <ng-flow-controls />
      </ng-flow>
    </div>
  `,
})
export class App {
  nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Hello' } },
    { id: '2', position: { x: 0, y: 100 }, data: { label: 'World' } },
  ]);
  edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);
}
```

## Documentation

- **Examples site:** https://GITHUB_OWNER.github.io/REPO_NAME/ (the `projects/demo` app: a chatbot builder, one page per feature, sub-flows, auto layout, theming, a stress test).
- **Library guide and API:** [projects/hesh/angular-flow/README.md](projects/hesh/angular-flow/README.md)
- **Compatibility** (Angular versions, zone.js, SSR): [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)
- **Performance numbers:** [docs/PERFORMANCE.md](docs/PERFORMANCE.md)
- **Roadmap:** [docs/ROADMAP.md](docs/ROADMAP.md)

## Workspace

| Path | What |
|---|---|
| `projects/hesh/angular-flow` | the library (`@heshorg/angular-flow`, with `/layout` and `/history` entry points) |
| `projects/demo` | the examples site, also the target of the e2e tests |
| `e2e` | Playwright tests |
| `scripts` | build and release helpers (CSS build, coverage floors, size budget, SSR smoke test, publish) |
| `.github/workflows` | CI, GitHub Pages deploy, release |

| Command | What |
|---|---|
| `npm start` | the examples site on http://localhost:4200 |
| `npm run build:lib` | builds the library into `dist/hesh/angular-flow` |
| `npm run build:demo` | builds the examples site |
| `npm run test:coverage` | library unit and component tests with coverage and the per-file floors |
| `npm run e2e` | Playwright tests against the demo, zoneless and with zone.js |
| `npm run build:ssr` | prerenders demo pages in Node and checks the HTML |
| `npm run check:size` | bundle size budget (after `build:lib`) |
| `npm run changeset` | records a change for the next release |

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it covers the setup, the tests, the style of
the code and how releases are made. In short: `npm ci`, make the change with a test, run `npm run test:coverage` and
`npm run e2e`, add a changeset with `npm run changeset`, and open a pull request.

## License

MIT
