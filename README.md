# Test Strategy Guard

**Enforce your frontend testing strategy.** Test Strategy Guard checks that every component, service and utility
has the right kind of test, that each test level follows its own rules, and that coverage is
measured across levels. It works with any framework, workspace tool or test runner through adapters.

```
src/app/users/user-card.component.ts
  5     error  UI component "UserCardComponent" has no component test.  artifact-spec
               Add user-card.component.cmp.spec.ts next to it. Classified because class UserCardComponent has @Component.

e2e/settings.e2e.ts
  2     error  e2e test "settings page" is missing the @critical tag.  level-budget

✖ tsg: 2 problems (2 errors, 0 warnings) in 1 project, 5 artifacts, 8 test files
```

> Status: early (0.x). The config format and rule set may change between minor versions.

## Why

Most teams agree on a test strategy like "unit tests for logic, component tests in isolation,
integration tests with the network mocked, a few e2e tests for critical flows", and then can't
enforce it. Test Strategy Guard enforces it in four layers:

| Layer | Tool | Enforces |
|---|---|---|
| Structure | `tsg check` | Each test file belongs to exactly one level. Each artifact has the test its kind requires. Projects contain the levels their type requires and none they forbid. E2E budget and tags. Exemption expiry. |
| Static | `@test-strategy-guard/eslint-plugin` | Rules for each level: no UI rendering in unit tests, no real HTTP in component tests, no mocks of internal modules in integration tests, no network mocking in e2e tests |
| Runtime | `@test-strategy-guard/runtime` | A network guard that makes un-mocked requests fail at levels that don't allow network access, even if the app code swallows the error |
| Coverage | `tsg coverage` | Merges the Istanbul reports of every level and checks the thresholds once, on the combined result |

The rules come from one config file. Test Strategy Guard also **generates** the Vitest projects, Jest projects,
Playwright test selection and ESLint blocks from that file, so the policy and the runners can't drift apart.

## Quick start

```sh
npx test-strategy-guard init          # detects Angular/React and writes tsg.config.ts
npm i -D test-strategy-guard @test-strategy-guard/preset-angular @test-strategy-guard/eslint-plugin
npx tsg check                         # or: npx tsg check --update-baseline on an existing codebase
```

The CLI installs two equivalent binaries: `test-strategy-guard` and the short alias `tsg`. Use the full
name with `npx` before the package is installed (`npx tsg` would fetch an unrelated package).

```ts
// tsg.config.ts
import { defineConfig } from 'test-strategy-guard';
import angular from '@test-strategy-guard/preset-angular';

export default defineConfig({
  extends: [angular],
  coverage: { thresholds: { lines: 80, branches: 75 } },
  exemptions: [{ path: 'src/legacy/**', reason: 'TICKET-123', expires: '2027-03-01' }],
});
```

```ts
// vitest.config.ts: unit + component + integration in one run, so coverage is combined
import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';
export default defineConfig(async () => ({
  test: { projects: await vitestProjects(), coverage: { provider: 'v8', reporter: ['json'] } },
}));
```

```js
// eslint.config.js
import { createConfig } from '@test-strategy-guard/eslint-plugin';
export default [...yourConfig, ...(await createConfig())];
```

```ts
// playwright.config.ts
import { playwrightTests } from '@test-strategy-guard/adapter-runner-playwright';
export default defineConfig({ ...(await playwrightTests()), use: { baseURL: process.env.E2E_BASE_URL } });
```

See [examples/](examples) for complete Angular and React setups.

## The default strategy

`recommended` (included by every preset) defines four levels:

| Level | Files | Env | Network | Other rules |
|---|---|---|---|---|
| `unit` | `*.unit.spec.*` | node (dom in the Angular/React presets) | denied | no UI rendering APIs |
| `component` | `*.cmp.spec.*` | dom | denied | no real HTTP client |
| `integration` | `*.int.spec.*` | dom | mocked only (MSW etc.) | no mocks of internal modules |
| `e2e` | `e2e/**/*.e2e.*` | browser | live | ≤ 20 tests, each tagged `@critical`, no network mocking |

Requirements are worked out from **what a project contains**:

| Requirement | Applies when |
|---|---|
| each `logic` / `util` artifact has a co-located `unit` test | always |
| each `ui` artifact has a co-located `component` test | always (so an app whose components all come from libraries needs none) |
| at least one `integration` test | the project is an app |
| at least one `e2e` test; none in libraries | the project is an app |

Projects are typed `app` or `lib` from (in order) `projects` in the config, `package.json#tsg.type`,
the workspace adapter (e.g. `angular.json` `projectType`), the framework adapter (`ng-package.json`),
then `package.json` (`exports`/`main`/`module` mean lib).

Everything can be changed: rename levels, add one (`contract`, `visual`), change patterns or budgets,
or replace requirements (one per level; later configs replace earlier ones).

## Commands

| Command | Does |
|---|---|
| `tsg check` | Runs all rules. `--reporter pretty\|json\|github`, `--update-baseline`, `--no-baseline`, `--max-warnings n` |
| `tsg explain <file>` | Shows a file's project, kind, the reason for its classification, its level and policy, and which required tests exist or are missing |
| `tsg coverage` | Merges `coverage.input` reports (or `--input` globs) and enforces `coverage.thresholds` |
| `tsg init` | Writes `tsg.config.ts` (`--preset angular\|react\|none`, `--force`) |

**Adopting on an existing codebase:** `tsg check --update-baseline` records the current violations in
`.tsg-baseline.json`. Commit it; later runs only report new violations.

**Overriding a classification:** add `// tsg-kind: util` (or `none`) to a file,
`// tsg-ignore-file`, or a `classify` glob in the config.

## Rules

| Id | Default | Checks |
|---|---|---|
| `test-file-level` | error | Every test file matches exactly one level |
| `artifact-spec` | error | Every artifact has a co-located test at the level its kind requires |
| `required-level` | error | Projects contain the levels their type requires |
| `forbidden-level` | error | Projects contain no level that's forbidden for their type (e.g. e2e in a library) |
| `level-budget` | error | Levels stay within `budget.maxTests`, and each test carries `budget.requireTag` |
| `exemption-expired` | error | No exemption is past its `expires` date |

Set a rule's severity under `rules: { 'artifact-spec': 'warn' }`. Add your own with `plugins: [defineRule({...})]`.

ESLint rules (`tsg/…`): `no-restricted-test-apis`, `no-internal-mocks`, `no-network-mocking`,
`no-focused-tests`, `require-test-tag`.

## Packages

| Package | |
|---|---|
| [`test-strategy-guard`](packages/cli) | CLI; re-exports the core API for config files |
| [`@test-strategy-guard/core`](packages/core) | Model, config loader, policy engine, built-in workspace adapters (single package, npm/yarn/pnpm workspaces) |
| [`@test-strategy-guard/runtime`](packages/runtime) | Network guard (fetch, XHR, WebSocket, node:http/https) |
| [`@test-strategy-guard/eslint-plugin`](packages/eslint-plugin) | Lint rules and flat-config generator |
| [`@test-strategy-guard/adapter-framework-angular`](packages/adapter-framework-angular) | Components, directives, services, pipes, functional guards and interceptors, signal stores; `angular.json` workspaces |
| [`@test-strategy-guard/adapter-framework-react`](packages/adapter-framework-react) | Components, `memo`/`forwardRef`, hooks, utilities |
| [`@test-strategy-guard/adapter-runner-vitest`](packages/adapter-runner-vitest) | Test listing; `vitestProjects()` |
| [`@test-strategy-guard/adapter-runner-jest`](packages/adapter-runner-jest) | Test listing; `jestProjects()` |
| [`@test-strategy-guard/adapter-runner-playwright`](packages/adapter-runner-playwright) | Test and tag listing; `playwrightTests()` |
| [`@test-strategy-guard/preset-angular`](packages/preset-angular), [`@test-strategy-guard/preset-react`](packages/preset-react) | Recommended levels + adapters |

## Writing adapters

```ts
import type { FrameworkAdapter, WorkspaceAdapter, RunnerAdapter } from '@test-strategy-guard/core';

export const svelte = (): FrameworkAdapter => ({
  name: 'svelte',
  extensions: ['svelte', 'ts'],
  detect: (project) => 'svelte' in project.dependencies,
  classify: ({ file }) => (file.endsWith('.svelte') ? [{ kind: 'ui', reason: 'it is a Svelte component' }] : []),
  testing: { uiImports: [{ module: '@testing-library/svelte' }] },
});
```

A `WorkspaceAdapter` implements `detect(rootDir)` and `discover(rootDir) → ProjectInfo[]`.
A `RunnerAdapter` implements `listTests({ file, source }) → TestCase[]`. `extractTestCases()` from core
handles Jest, Vitest, Mocha and Playwright style APIs.

## Roadmap

- Workspace adapters: Nx, Turborepo, Rush
- Framework adapters: Vue, Svelte, Solid, Lit
- Runner adapters: Cypress, WebdriverIO
- SARIF reporter; diff coverage for changed lines
- `tsg init` that also writes runner and ESLint config

## Development

```sh
npm install
npm test            # builds all packages, then runs the test suite
npm run check:examples
```

## License

[MIT](LICENSE)
