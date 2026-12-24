# Architecture overview

## The problem

Most frontend teams agree on a test strategy: unit tests for logic, component tests that render one component in
isolation, integration tests of component trees with the network mocked, and a handful of end-to-end tests for
critical flows. The agreement usually lives in a wiki page. Nothing checks it, so it erodes:

- A "unit" test quietly starts rendering the component tree.
- A component test makes a real HTTP call that happens to succeed on a developer's machine.
- An integration test mocks the very service it is supposed to integrate with.
- The e2e suite grows to hundreds of slow, flaky tests that duplicate lower levels.
- New services ship with no tests at all, and nobody notices because coverage is measured per runner and looks fine.

Each of these breaks a different part of the strategy, and no single tool can see them all. A coverage tool doesn't
know which *kind* of test covered a line. A linter sees one file at a time and can't tell that a service has no test
anywhere. A test runner doesn't know about levels.

Test Strategy Guard turns the strategy into a config file and enforces it with tools that each check
what they are able to see.

## Four enforcement layers

| Layer | Package | When it runs | What it can see | What it enforces |
|---|---|---|---|---|
| **Structure** | `test-strategy-guard` (CLI) on top of `@test-strategy-guard/core` | `tsg check`, in CI and locally | The whole workspace: every source file, every test file, every project | Each test file belongs to exactly one level; each artifact has the test its kind requires; projects contain the levels their type requires and none they forbid; e2e budget and tags; exemption expiry |
| **Static** | `@test-strategy-guard/eslint-plugin` | In the editor and in lint runs | One test file's AST | What a test at a given level may import and call: UI rendering APIs, real HTTP clients, internal module mocks, network mocking, focused tests, tags |
| **Runtime** | `@test-strategy-guard/runtime` | Inside the test process | Actual network calls | Un-mocked requests fail at levels whose network policy forbids them, even when the app code swallows the error |
| **Coverage** | `tsg coverage` | After the test runs | Istanbul reports from every level | Thresholds on the *combined* coverage of all levels |

The layers overlap on purpose. A network call written as `fetch(url)` is caught statically, but one built inside a
third-party SDK is only caught at runtime. A missing test is invisible to ESLint but obvious to `tsg check`. See
[Static and runtime enforcement](enforcement.md) for the static and runtime layers.

## One source of truth

All four layers, and the test runners themselves, read the same `tsg.config.ts`:

```mermaid
flowchart LR
  config["tsg.config.ts<br/>levels · requirements · adapters"]
  config --> check["tsg check<br/>(structure)"]
  config --> eslint["createConfig()<br/>ESLint flat config"]
  config --> vitest["vitestProjects()<br/>Vitest projects"]
  config --> jest["jestProjects()<br/>Jest projects"]
  config --> pw["playwrightTests()<br/>Playwright selection"]
  config --> cov["tsg coverage"]
  vitest --> guard["runtime network guard<br/>(setup files)"]
  jest --> guard
```

The runner configs are **generated** from the levels instead of written by hand next to them. If the `unit` level's
pattern changes, Vitest's `include`, ESLint's `files` and the structure check all change with it. Without this, the
policy and the runners drift apart: a test can match the `unit` pattern in the config but run in a Vitest project
with a DOM and no network guard. See [decision 6](decisions.md#6-generate-runner-and-lint-config-from-the-levels).

## Package map

```mermaid
flowchart TD
  cli["test-strategy-guard<br/>(CLI)"]
  core["@test-strategy-guard/core"]
  runtime["@test-strategy-guard/runtime<br/>(CommonJS)"]
  eslint["@test-strategy-guard/eslint-plugin"]
  ang["adapter-framework-angular"]
  react["adapter-framework-react"]
  vit["adapter-runner-vitest"]
  jest["adapter-runner-jest"]
  pw["adapter-runner-playwright"]
  pang["preset-angular"]
  preact["preset-react"]

  cli --> core
  eslint --> core
  ang --> core
  react --> core
  vit --> core
  vit --> runtime
  jest --> core
  jest --> runtime
  pw --> core
  pang --> ang & vit & jest & pw & core
  preact --> react & vit & jest & pw & core
```

| Package | Role | Depends on |
|---|---|---|
| `@test-strategy-guard/core` | Model, config loader, analysis, policy engine, built-in rules, workspace adapters, coverage merging, AST helpers | `typescript` (peer), `jiti`, `tinyglobby`, `picomatch`, `istanbul-lib-coverage` |
| `test-strategy-guard` | CLI (`tsg`); re-exports core so config files import from one place | core, `picocolors` |
| `@test-strategy-guard/runtime` | Network guard for test processes | Node built-ins only |
| `@test-strategy-guard/eslint-plugin` | Lint rules and the config generator | core, `eslint` (peer) |
| `adapter-framework-*` | Classify a framework's source files; describe its testing APIs | core, `typescript` (peer) |
| `adapter-runner-*` | List tests in a runner's files; generate that runner's config | core (+ runtime for Vitest and Jest) |
| `preset-*` | `recommended` + one framework adapter + all runner adapters + framework-specific overrides | adapters, core |

Three rules govern this graph:

1. **Core is framework-free.** Core never mentions Angular, React, Vitest or Playwright. Everything framework- or
   runner-specific lives in an adapter. Core does contain the npm/yarn/pnpm workspace adapters, because every
   JavaScript project has a `package.json` and they need no extra dependencies.
2. **The runtime depends on nothing.** It is loaded into every test process, so it uses Node built-ins only and is
   compiled to CommonJS so that Jest can load it without transforms.
3. **Users install what they use.** An Angular team installs the Angular preset and never downloads React-specific
   code. Each adapter can also be used without a preset.

## End-to-end data flow of `tsg check`

```mermaid
sequenceDiagram
  participant CLI as tsg check
  participant Cfg as loadConfig
  participant An as analyzeWorkspace
  participant WS as WorkspaceAdapter
  participant FW as FrameworkAdapter
  participant Eng as runCheck
  participant R as Rules
  participant RA as RunnerAdapter

  CLI->>Cfg: find and load tsg.config.*
  Cfg-->>CLI: ResolvedConfig (extends flattened, defaults filled)
  CLI->>Eng: runCheck(config)
  Eng->>An: analyze
  An->>WS: detect / discover(rootDir)
  WS-->>An: ProjectInfo[]
  loop each project
    An->>An: resolve type (app / lib)
    An->>FW: classify(file, source)
    FW-->>An: Classification[]
    An->>An: glob test files, match levels
  end
  An-->>Eng: WorkspaceAnalysis
  loop each project × rule
    Eng->>R: check(ctx)
    R->>RA: listTests(file) (budget rule only)
    R-->>Eng: report(diagnostic)
  end
  Eng->>Eng: drop exempted, drop baselined, sort
  Eng-->>CLI: CheckResult
  CLI->>CLI: format (pretty / json / github), exit code
```

1. **Load the config** ([configuration.md](configuration.md)). Find the nearest `tsg.config.*`, import it with
   jiti, flatten `extends`, validate, fill in defaults.
2. **Analyze** ([analysis.md](analysis.md)). Discover projects, type them, classify sources into artifacts, and assign
   test files to levels. The analysis is pure data and has no opinions. It doesn't decide whether anything is wrong.
3. **Run the rules** ([rules-and-reporting.md](rules-and-reporting.md)). Each rule runs once per project against a
   `ProjectContext` and reports diagnostics.
4. **Filter.** Remove diagnostics covered by an active exemption or by the baseline; report expired exemptions.
5. **Report.** Format for a human, for a machine or for GitHub annotations; derive the exit code.

Analysis and rules are separate so that `tsg explain` can reuse the analysis without running rules, and so that
custom rules receive the same model the built-in ones do.

## Principles

These come from the code and from [CONTRIBUTING.md](../CONTRIBUTING.md). Later documents refer back to them.

1. **Mechanism in core, knowledge in adapters.** Core knows about levels, kinds and requirements. Adapters know what a
   React component looks like.
2. **Policy is data.** The default strategy (`recommended`) is an ordinary preset built with the same `definePreset`
   that users have. Nothing in the engine treats `unit` or `e2e` specially. Levels can be renamed, added or removed.
3. **Static over executed.** Classification and test listing parse source code with the TypeScript compiler API and
   never run user code. `tsg check` is fast, needs no browser, and works on a repo whose dependencies aren't installed
   (the `examples/` directory has none).
4. **Every diagnostic says what to do.** Messages state the problem, hints state the fix ("Add
   `user-card.component.cmp.spec.ts` next to it") and the evidence ("Classified because class `UserCardComponent` has
   `@Component`"). A rule that can only say "wrong" isn't finished.
5. **Explainable decisions.** Every classification has a human-readable `reason`. `tsg explain` exists so that nobody
   has to read the source to find out why a file was flagged.
6. **Gradual adoption.** Baselines, dated exemptions, per-rule severities, file pragmas and `classify` overrides let a
   team turn the tool on for an existing codebase on day one and tighten it over time.
7. **New checks start as warnings.** A rule ships as `warn` first and becomes `error` in the next major release, so
   upgrading never breaks a build unexpectedly.

## Known limitations

These follow from the design choices above. Each one is discussed where it comes up.

- Classification looks at top-level declarations only, and test listing is static. Dynamically generated tests
  (`it.each(table)(…)`, tests created in loops) are not counted toward budgets.
- Tests are matched to the files they test by file name and location (co-location), not by import graph. A test in an
  unrelated directory doesn't satisfy a requirement.
- There is one requirement per level. Two different requirements for the same level can't coexist; the later one
  replaces the earlier.
- The runtime guard covers `fetch`, `XMLHttpRequest`, `WebSocket` and `node:http`/`node:https`. Raw sockets
  (`node:net`), `undici`'s own API and child processes are not intercepted.
- Coverage merging reads Istanbul JSON only.
- Only Angular and React framework adapters, and Vitest, Jest and Playwright runner adapters, exist so far. See the
  roadmap in the [root README](../README.md#roadmap).
