# Development guide

## Repository layout

```
.
├── packages/                 # one directory per published package (npm workspaces)
│   └── <name>/
│       ├── src/              # TypeScript sources
│       ├── test/             # Vitest tests (*.test.ts), run against built output
│       ├── dist/             # build output (git-ignored)
│       ├── package.json
│       └── tsconfig.json     # extends ../../tsconfig.base.json, references its dependencies
├── examples/                 # conforming sample projects; also fixtures for the CLI tests
├── docs/                     # this documentation
├── tsconfig.base.json        # shared compiler options
├── tsconfig.json             # solution file: references every package
└── vitest.config.ts          # runs packages/*/test/**/*.test.ts
```

## Build

```sh
npm install
npm run build     # tsc -b
npm run clean     # tsc -b --clean
```

Packages are built with **TypeScript project references** (`composite: true`, `tsc -b`):

- Each package's `tsconfig.json` lists the packages it depends on under `references`, so `tsc -b` builds them in
  dependency order and rebuilds only what changed (state in `tsconfig.tsbuildinfo`).
- There is no bundler. Each package's output is its `src/` compiled one-to-one into `dist/`, with declarations,
  declaration maps and source maps. Published code is readable and stack traces point at real files.
- `module` and `moduleResolution` are `NodeNext`, so imports use explicit `.js` extensions and match what Node
  resolves at runtime.
- `verbatimModuleSyntax` is on, so type-only imports must be written as `import type`. The runtime package turns it
  off, because it is compiled to CommonJS and uses `import x = require(...)`.

All packages are ESM (`"type": "module"`) except `@test-strategy-guard/runtime`, which is CommonJS
([decision 12](decisions.md#12-the-runtime-is-commonjs-with-no-dependencies)).

## Tests

```sh
npm test                  # build, then vitest run
npm run test:watch        # vitest in watch mode (run npm run build first)
npm run check:examples    # run the built CLI against both examples
```

Tests import packages by name (`@test-strategy-guard/core`), which resolve through the workspace symlinks to the
**built** `dist/`. That's why `npm test` builds first. Tests exercise the same artifacts users get, including the
`exports` maps and the ESM/CJS boundary of the runtime package.

| Package | What its tests cover |
|---|---|
| core | Engine end to end on temporary fixture workspaces: conforming apps, each rule, libraries vs apps, budgets, exemptions and expiry, pragmas and `classify`, npm workspaces, the baseline; spec matching; AST test listing; the pnpm parser |
| adapter-framework-* | Each classification rule, on inline source strings |
| eslint-plugin | Each rule with ESLint's `RuleTester`, valid and invalid cases |
| runtime | Blocking `fetch` and `node:http`, allowed hosts, restore, `live`, env parsing |
| cli | Both examples pass with zero diagnostics and the expected classifications; generated Vitest, Playwright and ESLint configs match the levels |

### The examples

[`examples/`](../examples) contains an Angular app and a React library that conform to the default strategy. Their
dependencies are **not installed**. They are used as fixtures, and running Test Strategy Guard on them shows that
analysis needs no installed dependencies. CI runs `tsg check --reporter github` against both on Node 20, 22 and 24.

When you change classification or a default, update the examples and the expectations in
`packages/cli/test/examples.test.ts` together.

## Conventions

From [CONTRIBUTING.md](../CONTRIBUTING.md) and the existing code:

- **Core stays framework-free.** If a change in core mentions a framework, runner or workspace tool by name, it belongs
  in an adapter.
- **New checks ship as `warn`** and become `error` in the next major release.
- **Every diagnostic says what to do.** Give each `report()` a `hint`, and include the evidence when the
  diagnostic comes from an inference.
- **Rule messages are part of the contract**, because baseline fingerprints include them. Treat rewording as a
  change worth a release note.
- **Every classification has a `reason`** that completes the sentence "Classified because …".
- **No new runtime dependencies** in `@test-strategy-guard/runtime`, and think twice before adding one anywhere else.
- Defaults live in `resolveConfig` (or in an adapter's options), never scattered as `??` fallbacks in rules.

## How to…

### Add a built-in rule

1. Implement it with `defineRule` in `packages/core/src/rules.ts` (or a new file), with `defaultSeverity: 'warn'`.
2. Add it to `builtinRules`.
3. Add fixture-based tests in `packages/core/test/engine.test.ts`.
4. Document it in the rules tables of the root README, the core README and
   [rules-and-reporting.md](rules-and-reporting.md).

### Add a level setting

1. Add the field to `LevelConfig` in `types.ts`.
2. Decide which layer enforces it: a structure rule in core, an ESLint rule produced by `createConfig()`, a runtime
   behaviour in the generated runner configs, or several.
3. Make the setting framework-neutral. If enforcement needs framework knowledge, add it to `FrameworkTestingApis`
   and have the adapters provide it, as `ui` and `isolate` do.

### Add a framework adapter

1. Create `packages/adapter-framework-<name>` (copy the React adapter's `package.json` and `tsconfig.json`).
2. Implement `FrameworkAdapter`: `extensions`, `detect`, `classify`, default `ignore`, and `testing` APIs.
3. Add the package to the root `tsconfig.json` references.
4. Test each classification row in `test/classify.test.ts`.
5. Optionally add a `preset-<name>` combining it with `recommended` and the runner adapters.

See [adapters.md](adapters.md#writing-an-adapter) for guidelines.

### Add a runner adapter

1. Create `packages/adapter-runner-<name>` implementing `RunnerAdapter.listTests`, usually by calling
   `extractTestCases` with the runner's function names.
2. If the runner can be configured from the levels, add a generator (`<name>Tests()` or `<name>Projects()`) that
   maps `match`, `env`, `network` and `budget`, places the network guard before user setup files, and accepts
   escape-hatch options.
3. Add it to the presets' `runners` if it should be available by default.

### Add a workspace adapter

Implement `WorkspaceAdapter` (`detect`, `discover`). If it needs no dependencies and applies to most JavaScript
repositories, it may live in core next to `nodeWorkspaces`. Otherwise give it its own package, or put it in the
relevant framework adapter, as `angularCliWorkspace` is. Users put it before `'auto'` in `workspace`.

## Releasing

All packages are versioned together (currently `0.1.0`) and depend on each other with `^0.1.0`. While in `0.x`,
the config format and rule set may change between minor versions. Call out breaking changes, including renamed
environment variables and reworded rule messages, in the release notes.
