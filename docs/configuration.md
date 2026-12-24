# Configuration

Source: [`packages/core/src/config.ts`](../packages/core/src/config.ts),
[`packages/core/src/types.ts`](../packages/core/src/types.ts),
[`packages/core/src/recommended.ts`](../packages/core/src/recommended.ts).

## Three shapes of config

| Type | Who writes it | Purpose |
|---|---|---|
| `TestStrategyGuardConfig` | Users, in `tsg.config.ts` | Partial, may `extend` presets |
| `TestStrategyGuardPreset` | Preset authors | Same as a config, plus a `name` |
| `ResolvedConfig` | The loader | Complete, flattened, validated, with defaults and absolute paths. Everything downstream reads only this |

Downstream code never handles a partial config. Defaults are applied exactly once, in `resolveConfig`, so no rule or
adapter needs to know them. Code such as `level.match ?? ...` scattered through the engine would let different parts
of the tool disagree about defaults.

`defineConfig` and `definePreset` are identity functions. They exist for type inference and autocomplete in the config
file, and they make presets and configs the same kind of value. The built-in strategy, `recommended`, is just
`definePreset({...})`, with no special treatment in the engine.

## Finding the config

`findConfigFile(cwd)` walks from `cwd` up to the filesystem root and returns the first of:

```
tsg.config.ts  tsg.config.mts  tsg.config.js  tsg.config.mjs  tsg.config.cjs
```

Searching upwards means `tsg` works from any subdirectory, and in a monorepo you can run it inside a package and it
will find the workspace config. `--config` or `configFile` skips the search.

The directory containing the config file becomes `rootDir`, the workspace root. All workspace-relative paths
(exemption globs, coverage inputs, the baseline file) resolve against it, never against the current directory, so
results don't depend on where the command was run.

## Loading TypeScript without a build step

The file is imported with [jiti](https://github.com/unjs/jiti) (`interopDefault: true`). jiti transpiles TypeScript on
the fly and handles ESM/CJS interop, so:

- users write `tsg.config.ts` with full types and no `tsc` step;
- the same loader works for `.mjs`, `.cjs` and `.ts`;
- `export default` and `module.exports` both work.

The alternatives were to require a compiled `.js` config (friction, and types are lost) or to depend on a heavier
bundler-based loader. jiti is small, widely used for this purpose (Nuxt, UnoCSS, ESLint's own TS config loading), and
needs no setup.

Any load failure becomes a `ConfigError` with the file path. The CLI prints `ConfigError`s as one line and exits with
code `2`, and prints a stack trace only for unexpected errors. A broken config is a user error, not a crash.

## Flattening `extends`

```ts
export function flattenConfig(config) {
  const { extends: parents = [], ...own } = config;
  return [...parents.map(flattenConfig), own].reduce(mergeConfigs, {});
}
```

Resolution is depth-first: each parent is flattened recursively, then the parents are merged in order, then the
config's own values are merged on top. With `extends: [a, b]`, `b` overrides `a` and the config overrides both. This
is the same left-to-right rule as ESLint and TypeScript `extends`, so it should be unsurprising.

## Merge semantics

`mergeConfigs(base, override)` decides the shape of every customisation, so each field's strategy was chosen
deliberately:

| Field | Strategy | Why |
|---|---|---|
| `levels` | Deep merge per level, field by field | `levels: { unit: { env: 'dom' } }` should change one field of the inherited `unit` level, not replace its pattern, runner and policy. The Angular and React presets rely on this |
| `frameworks`, `runners` | Concatenate, keyed by `name`; a later entry with the same name replaces the earlier one in place | Adding a runner must not drop the preset's runners, while re-declaring `vitest()` with different options should replace it and not run twice |
| `plugins` (custom rules) | Concatenate, keyed by rule `id` | Same reasoning: add or replace, never duplicate |
| `requirements` | Concatenate, keyed by `level` | See below |
| `rules`, `classify`, `projects`, `sources`, `tests` | Shallow object merge | These are maps; later keys win |
| `exemptions` | Concatenate | Exemptions are independent. A preset's exemptions shouldn't be lost when a user adds one |
| `coverage` | Shallow merge, with `thresholds` merged one level deeper | Overriding `lines` shouldn't erase an inherited `branches` threshold |
| `workspace`, `baseline` | Replace | Single values |

### One requirement per level

Requirements are keyed by `level`, so a config can replace the inherited requirement for a level by declaring a new one:

```ts
requirements: [{ level: 'integration', when: (ctx) => ctx.project.tags.includes('has-api') }]
```

This replaces `recommended`'s "every app needs integration tests" requirement without having to copy the other three.
The alternative (concatenating everything) would leave users with no way to remove or weaken an inherited
requirement short of rebuilding the preset by hand. The cost is that a level can have only one requirement. If you need
two conditions, combine them in one `when`. If you need two artifact rules for one level, list both kinds in
`artifacts`. See [decision 9](decisions.md#9-one-requirement-per-level).

`byKey` preserves first-seen order while letting later entries win. It deletes and then re-inserts the key, so the
winning entry moves to the end. Rule execution order therefore follows declaration order, with overrides last.

## Validation

`resolveConfig` fails fast with a `ConfigError` that names the config file when:

- a level has no `match` pattern;
- a requirement references a level that doesn't exist (a typo such as `level: 'intgration'` would otherwise disable a
  requirement silently);
- an exemption has neither `path` nor `project`, or has no `reason`;
- an exemption's `expires` is not `YYYY-MM-DD`.

A required `reason` on exemptions is deliberate: an exemption without a reason or a ticket number is never revisited.

## Defaults

| Setting | Default | Reasoning |
|---|---|---|
| `workspace` | `'auto'` | npm/yarn/pnpm workspaces if present, else a single project |
| `sources.include` | `src/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs,vue,svelte}` | The common frontend convention. Vue and Svelte are included so that future adapters work without config changes |
| `sources.exclude` | build output, `.d.ts`, stories, `__mocks__`, `__fixtures__`, `__tests__`, `test(s)`, `testing`, test setup files | Test infrastructure is not production code and shouldn't demand its own tests. User excludes are **appended**, never replacing these |
| `tests.include` | `**/*.{spec,test}.*` and `**/*.e2e.*`, plus every level pattern | Deliberately broader than the level patterns. A file named `foo.spec.ts` that matches no level is exactly what `test-file-level` should catch, so it must be discovered first |
| always ignored | `node_modules`, `dist`, `build`, `coverage`, `.angular`, `.next`, `.nuxt`, `.svelte-kit`, `out-tsc` | Build output of the common frontend toolchains |
| `tests.suffixTokens` | `spec test unit cmp int integration component e2e` + every level name + user tokens | Used for co-location matching (see [analysis](analysis.md#matching-tests-to-artifacts)). Level names are added automatically so a custom `contract` level works without extra config |
| `coverage.input` | `coverage/**/coverage-final.json` | Where Vitest and Jest write Istanbul JSON by default |
| `baseline` | `.tsg-baseline.json`, next to the config | Committed alongside the config it belongs to |

## The `recommended` preset

`recommended` encodes the default strategy in about 50 lines of data:

| Level | `match` | `runner` | `env` | `network` | Other |
|---|---|---|---|---|---|
| `unit` | `**/*.unit.spec.{ts,tsx,js,jsx}` | vitest | node | deny | `ui: 'forbid'` |
| `component` | `**/*.cmp.spec.{ts,tsx,js,jsx}` | vitest | dom | deny | `isolate: true` |
| `integration` | `**/*.int.spec.{ts,tsx,js,jsx}` | vitest | dom | mock-only | `mocks: 'boundary-only'` |
| `e2e` | `e2e/**/*.e2e.{ts,js}` | playwright | — | live | `budget: { maxTests: 20, requireTag: '@critical' }` |

Requirements:

| Level | Rule |
|---|---|
| `unit` | Every `logic` and `util` artifact has a co-located unit test |
| `component` | Every `ui` artifact has a co-located component test |
| `integration` | Apps have at least one integration test |
| `e2e` | Apps have at least one e2e test; libraries may not have any (`forbidOtherwise`) |

The reasoning behind these choices:

- **Level by file name** (`.unit.spec`, `.cmp.spec`, `.int.spec`) instead of by directory: the level is visible in
  every editor tab, in stack traces and in code review, and tests can sit next to the code they test. See
  [decision 4](decisions.md#4-identify-levels-by-file-name).
- **Integration and e2e are required per project, not per artifact.** Integration tests exercise component trees and
  e2e tests exercise flows, neither of which corresponds to one file. Requiring one per component would push teams
  toward many shallow integration tests, which is the opposite of the intent.
- **Libraries are exempt from integration and forbidden from e2e.** A library has no deployed backend to test
  against. Its consumers' e2e suites cover it in context.
- **A requirement applies only when there is something to test.** "Every `ui` artifact has a component test"
  produces nothing for an app whose components all come from a library, so no special case is needed.
- **Budget and tag on e2e.** E2E tests are the slowest and flakiest. Capping the count and requiring `@critical` makes
  each new e2e test a deliberate choice. `playwrightTests()` turns the same tag into Playwright's `grep`.

The framework presets change exactly one level field each: they set `unit.env` to `dom`, because Angular's `TestBed`
and React's `renderHook` need a DOM even when nothing is rendered. Rendering is still forbidden at that level, by the
ESLint plugin through `ui: 'forbid'`. The environment and the "no UI" policy are separate settings for this reason.
