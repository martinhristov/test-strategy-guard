# @test-strategy-guard/core

The engine behind [Test Strategy Guard](../../README.md): the data model, the config loader, the policy engine
with its built-in rules, workspace discovery, coverage merging, and helpers for writing adapters.

Core knows nothing about any framework or test runner. Framework, workspace and runner knowledge lives in
adapters, which plug into core through the interfaces described below.

Most users don't install this package directly: the [`test-strategy-guard`](../cli) CLI re-exports all of it.
Install core when you write an adapter, a preset or a custom rule, or call the engine from your own tooling.

```sh
npm i -D @test-strategy-guard/core
```

Requires Node.js 20 or later and TypeScript 5 or later (a peer dependency).

## How a check works

1. **Load the config.** `loadConfig()` finds the nearest `tsg.config.{ts,mts,js,mjs,cjs}`, loads it with
   [jiti](https://github.com/unjs/jiti) (so TypeScript works without a build), flattens `extends` and fills in defaults.
2. **Discover projects.** A workspace adapter lists the projects. `'auto'` tries npm/yarn/pnpm workspaces, then
   treats the root as a single project.
3. **Type each project** as `app` or `lib`, from (in order) `projects` in the config, `package.json#tsg.type`,
   the workspace adapter, a framework adapter's `inferProjectType`, and finally `package.json`
   (`exports`/`main`/`module` mean `lib`).
4. **Classify sources.** Each file matching `sources.include` goes to the framework adapters, which return
   artifacts of kind `ui`, `logic`, `util` or a custom kind, each with a human-readable reason.
5. **Assign test files to levels** by matching each level's `match` globs.
6. **Run the rules**, then drop diagnostics covered by an active exemption or by the baseline.

## Config reference

```ts
import { defineConfig, recommended } from '@test-strategy-guard/core';

export default defineConfig({
  extends: [recommended],
  workspace: 'auto',                    // or a WorkspaceAdapter, or a list tried in order
  frameworks: [/* FrameworkAdapter */],
  runners: [/* RunnerAdapter */],
  plugins: [/* custom Rule */],
  levels: {
    unit: { env: 'dom' },               // merged into the inherited level
    contract: { match: '**/*.contract.spec.ts', runner: 'vitest', network: 'mock-only' },
  },
  requirements: [{ level: 'contract', when: (ctx) => ctx.project.tags.includes('api') }],
  rules: { 'artifact-spec': 'warn' },
  sources: { include: ['src/**/*.ts'], exclude: ['**/generated/**'] },
  tests: { include: ['**/*.spec.ts'], exclude: [], suffixTokens: ['contract'] },
  classify: { '**/legacy/**': 'none', '**/*.store.ts': 'logic' },
  projects: { 'my-app': { type: 'app', tags: ['api'] } },
  exemptions: [{ path: 'src/legacy/**', reason: 'TICKET-123', expires: '2027-03-01', rules: ['artifact-spec'] }],
  coverage: { input: ['coverage/**/coverage-final.json'], thresholds: { lines: 80 } },
  baseline: '.tsg-baseline.json',
});
```

### Levels

| Field | Description |
|---|---|
| `match` | Required. Globs relative to each project root |
| `runner` | Name of the runner adapter that runs the level (`vitest`, `jest`, `playwright`) |
| `env` | `node` or `dom` |
| `network` | `deny`, `mock-only` or `live`; enforced at runtime by [`@test-strategy-guard/runtime`](../runtime) |
| `ui` | `forbid` disallows UI rendering APIs (enforced by the ESLint plugin) |
| `mocks` | `boundary-only` disallows module mocks of internal code |
| `isolate` | Disallows imports that wire real infrastructure, such as a real HTTP client |
| `budget` | `{ maxTests?, requireTag? }` |

### Requirements

A requirement belongs to one level. With `artifacts`, every artifact of those kinds needs a co-located test at
that level. Without `artifacts`, the project needs at least one test at that level. `when(ctx)` limits where the
requirement applies, and `forbidOtherwise: true` makes tests at that level an error where `when` is false.

A test is co-located when it sits in the same directory as the artifact or in a sibling `__tests__` directory,
and its name is the artifact's name plus test tokens (`user.service.ts` → `user.service.unit.spec.ts`).
The tokens are `spec`, `test`, `unit`, `cmp`, `int`, `integration`, `component`, `e2e`, every level name,
and `tests.suffixTokens`.

### Merging

`extends` is resolved depth-first: parents in order, then the config itself. Later values win. Levels are merged
field by field. Frameworks, runners and plugins are keyed by `name`/`id`, and requirements by `level`, so a later
entry replaces an earlier one with the same key. Exemptions are concatenated.

### Classification overrides

In order of precedence: a `classify` glob in the config (`'none'` excludes the file), a
`// tsg-ignore-file` comment, a `// tsg-kind: <kind>` comment (`none` excludes the file), then the framework
adapters.

### Defaults

- Sources: `src/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs,vue,svelte}`, excluding `.d.ts`, stories, `__mocks__`,
  `__fixtures__`, `__tests__`, `test(s)`/`testing` directories and test setup files.
- Tests: `**/*.{spec,test}.*` and `**/*.e2e.*`, plus every level pattern.
- Always ignored: `node_modules`, `dist`, `build`, `coverage`, `.angular`, `.next`, `.nuxt`, `.svelte-kit`, `out-tsc`.
- Projects nested inside another project are excluded from the outer one.

## The `recommended` preset

`recommended` defines four levels: `unit` (`*.unit.spec.*`), `component` (`*.cmp.spec.*`),
`integration` (`*.int.spec.*`) and `e2e` (`e2e/**/*.e2e.*`), with requirements that depend on whether a project
is an app or a library. See the [root README](../../README.md#the-default-strategy) for the full table.
The framework presets build on it.

## Built-in rules

| Id | Checks |
|---|---|
| `test-file-level` | Every test file matches exactly one level |
| `artifact-spec` | Every artifact has a co-located test at the level its kind requires |
| `required-level` | Projects contain the levels their type requires |
| `forbidden-level` | Projects contain no level that is forbidden for their type |
| `level-budget` | Levels stay within `budget.maxTests`, and each test carries `budget.requireTag` |
| `exemption-expired` | No exemption is past its `expires` date |

All default to `error`. Set a severity (`off`, `warn`, `error`) under `rules`.

## API

```ts
import { loadConfig, runCheck, analyzeWorkspace, checkCoverage } from '@test-strategy-guard/core';

const config = await loadConfig({ cwd: 'apps/web' });
const result = await runCheck({ config });          // { diagnostics, analysis, suppressed, ... }
const analysis = await analyzeWorkspace(config);    // projects, artifacts, test files
const coverage = await checkCoverage(config);       // merged totals and threshold failures
```

| Export | Purpose |
|---|---|
| `defineConfig`, `definePreset` | Typed identity helpers for config files and presets |
| `loadConfig`, `resolveConfig`, `flattenConfig`, `mergeConfigs`, `findConfigFile` | Config loading and merging |
| `runCheck` | Run every rule, apply exemptions and the baseline. `baseline: 'use' \| 'ignore' \| 'update'`, `today` to fix the date |
| `analyzeWorkspace`, `createProjectContext` | Discovery and classification without running rules |
| `readBaseline`, `writeBaseline`, `fingerprint` | Baseline file handling |
| `checkCoverage` | Merge Istanbul reports and check thresholds |
| `defineRule`, `builtinRules` and each built-in rule | Rule authoring |
| `findSpecsFor`, `suggestSpecName`, `specMatchesStem` | Co-located spec matching |
| `nodeWorkspaces`, `singleProject`, `parsePnpmWorkspace` | Built-in workspace adapters |
| `extractTestCases`, `parseSource`, `isExported`, `lineOf`, … | AST helpers for adapters |
| `ConfigError` | Thrown for invalid or missing configuration |

All types (`ResolvedConfig`, `LevelConfig`, `Artifact`, `Diagnostic`, …) are exported too.

## Writing a custom rule

```ts
import { defineConfig, defineRule, recommended } from '@test-strategy-guard/core';

const noWipTests = defineRule({
  id: 'no-wip-tests',
  meta: { description: 'No test files under wip/ directories.', defaultSeverity: 'warn' },
  check(ctx) {
    for (const tf of ctx.testFiles) {
      if (ctx.relative(tf.file).includes('/wip/')) {
        ctx.report({ file: tf.file, message: 'Test file is in a wip/ directory.', hint: 'Move it next to its subject.' });
      }
    }
  },
});

export default defineConfig({ extends: [recommended], plugins: [noWipTests] });
```

The rule context gives you the project, its artifacts and test files, `artifactsOf(...kinds)`,
`testFilesOf(level)`, `findSpecs(artifact, level)`, `listTests(file)` and `report()`. Each rule runs once per project.

## Writing adapters

```ts
import type { FrameworkAdapter, WorkspaceAdapter, RunnerAdapter } from '@test-strategy-guard/core';
import { extractTestCases } from '@test-strategy-guard/core';

export const svelte = (): FrameworkAdapter => ({
  name: 'svelte',
  extensions: ['svelte', 'ts'],
  detect: (project) => 'svelte' in project.dependencies,
  classify: ({ file }) => (file.endsWith('.svelte') ? [{ kind: 'ui', reason: 'it is a Svelte component' }] : []),
  testing: { uiImports: [{ module: '@testing-library/svelte' }] },
});

export const mocha = (): RunnerAdapter => ({
  name: 'mocha',
  listTests: ({ file, source }) => extractTestCases(file, source, { testFunctions: ['it'], describeFunctions: ['describe', 'context'] }),
});
```

- **`FrameworkAdapter`**: `classify()` returns the artifacts in a file. `testing` lists the framework's UI
  rendering and infrastructure APIs, which the ESLint plugin forbids at levels with `ui: 'forbid'` or `isolate: true`.
  Optional `ignore` globs, `detect()` and `inferProjectType()`.
- **`WorkspaceAdapter`**: `detect(rootDir)` and `discover(rootDir) → ProjectInfo[]`.
- **`RunnerAdapter`**: `listTests({ file, source }) → TestCase[]`, used by the `level-budget` rule and `tsg explain`.
  `extractTestCases()` handles Jest, Vitest, Mocha and Playwright style APIs, including tags in titles,
  `{ tag }` options and enclosing `describe` blocks.

## License

MIT
