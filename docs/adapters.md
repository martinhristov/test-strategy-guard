# Adapters

Source: the interfaces in [`packages/core/src/types.ts`](../packages/core/src/types.ts), and the packages
`adapter-framework-*` and `adapter-runner-*`.

Adapters are how Test Strategy Guard stays framework-agnostic. Core defines the concepts (projects, artifacts, kinds,
levels, tests) and adapters translate a specific ecosystem into those concepts. There are three kinds, matching the
three things that vary between codebases:

| Adapter | Answers | Interface |
|---|---|---|
| `WorkspaceAdapter` | Where are the projects, and what type are they? | `detect(rootDir)`, `discover(rootDir) → ProjectInfo[]` |
| `FrameworkAdapter` | What is in this source file? Which test APIs render UI or wire real infrastructure? | `classify({ file, source, project }) → Classification[]`, plus `extensions`, `ignore`, `detect`, `inferProjectType`, `testing` |
| `RunnerAdapter` | What tests are in this test file, and with which tags? | `listTests({ file, source }) → TestCase[]` |

Adapters are plain objects returned by factory functions (`angular()`, `vitest()`), not classes. A factory takes
options, makes the adapter easy to construct inline in a config, and lets `mergeConfigs` key adapters by their
`name`.

## Why split framework and runner adapters

Frameworks and runners vary independently. Angular can be tested with Vitest, Jest or Karma; React with Vitest or Jest;
e2e with Playwright or Cypress. Combining them (an "Angular + Vitest adapter") would multiply packages. Kept apart, they
combine freely: a level names its runner (`runner: 'jest'`), and a project's frameworks are detected independently.

Runner adapters also do a second job that has nothing to do with checking: they **generate runner configuration**
from the levels (`vitestProjects()`, `jestProjects()`, `playwrightTests()`). This lives in the runner adapter package
because it is the one place that knows both the levels and the runner's config format.

## Framework adapters

```ts
interface FrameworkAdapter {
  name: string;
  extensions: string[];
  ignore?: string[];
  detect?(project): boolean;
  inferProjectType?(project): 'app' | 'lib' | undefined;
  classify(input): Classification[];
  testing?: { uiImports?; uiMembers?; isolationImports? };
}
```

### Classification by static analysis

Both built-in framework adapters parse source with the **TypeScript compiler API** (`parseSource` in core, which
picks the right `ScriptKind` for `.ts`, `.tsx`, `.js` and `.jsx`). They look only at **top-level statements** and
never type-check or resolve imports.

- **The TypeScript parser** handles TS, TSX, JS and JSX, decorators and every syntax the frameworks use. It is already
  in every TypeScript project, so it's a peer dependency with no extra install, and its AST is stable and well
  documented. A lighter parser would need plugins for decorators and TSX, and a regex approach would break on the
  first multi-line decorator.
- **Parsing only, no type-checking.** Building a `Program` would mean loading `tsconfig`, resolving every import and
  reading `node_modules`. That is seconds or minutes on a large repo and fails when dependencies aren't installed.
  Parsing a file is milliseconds and needs nothing but its text. The examples in this repository are analyzed without
  their dependencies installed for exactly this reason.
- **Top-level only.** Components, services, hooks and utilities that need their own tests are exported module-level
  declarations. Nested functions are implementation details of their parent.

The trade-off is that classification is heuristic, based on syntax and naming conventions. Every heuristic is
documented, every decision carries a `reason`, and `// tsg-kind:` pragmas and `classify` globs correct the cases it
gets wrong.

### Angular

| Construct | Kind | Signal |
|---|---|---|
| `@Component`, `@Directive` class | `ui` | Decorator name (works for `@Component(...)` and `@ng.Component(...)`) |
| `@Injectable`, `@Pipe` class | `logic` | Decorator name |
| Exported function typed `CanActivateFn`, `CanMatchFn`, `ResolveFn`, `HttpInterceptorFn`, … | `logic` | Type annotation text |
| Exported function named `*Guard`, `*Interceptor`, `*Resolver` | `logic` | Name, for untyped functional guards |
| Exported `signalStore(...)`, `createInjectable(...)` | `logic` | Factory call |
| Other exported functions, in files without decorated classes | `util` | Fallback |

Reasoning:

- **Pipes are `logic`, not `ui`.** A pipe is a pure transform. It is tested by calling `transform()`, with no
  rendering.
- **Functional guards and interceptors are `logic`.** Since Angular 15 these are plain functions, which would
  otherwise be classified `util`. They depend on DI (`inject()`) and are tested with `TestBed`, like services.
  The type annotation is the most reliable signal, with the naming convention as a fallback for untyped ones.
- **No `util` in files with decorated classes.** Helper functions exported next to a component are part of that
  component's file and are covered by its tests. Requiring a separate unit test file for them would be noise.
- **Default ignores** cover files that are wiring, not logic: `main.ts`, route tables, `app.config.ts`, `NgModule`s,
  environments, and public API barrels. The preset additionally excludes the app shell (`app.component.ts`, `app.ts`),
  which integration tests cover.

`angularCliWorkspace()` lives in the same package because `angular.json` is an Angular concept, and core must not know
about it.

### React

| Construct | Kind | Signal |
|---|---|---|
| PascalCase (or default-exported) function that contains JSX or `createElement` | `ui` | Name + body |
| `memo(...)`, `forwardRef(...)`, `lazy(...)` (with or without `React.`) | `ui` | Wrapper call |
| Class extending `Component` / `PureComponent` | `ui` | Heritage clause |
| Exported `use*` function, or `use*` = call result (e.g. zustand `create`) | `logic` | Name |
| Other exported functions, in files without components | `util` | Fallback |

Reasoning:

- **React has no decorators**, so classification relies on the conventions the React ecosystem itself enforces:
  PascalCase for components (JSX requires it) and the `use` prefix for hooks (the Rules of Hooks lint rule requires it).
- **Both name and body for components.** PascalCase alone would catch classes and constants; JSX alone would catch
  render helpers like `renderRow()`. Both together are a strong signal.
- **Hooks are `logic`.** A custom hook holds state and effects, and is tested with `renderHook`, without rendering UI.
  This is why the React preset gives unit tests a DOM environment while still forbidding `render`.
- **All export forms are recognised**: inline `export`, `export { a, b as c }`, and `export default` of a name or an
  expression, because real codebases mix all three.

### `testing`: framework knowledge for the ESLint plugin

A framework adapter also lists its testing APIs:

```ts
testing: {
  uiImports: [{ module: '@testing-library/angular' }, { module: '@angular/core/testing', names: ['ComponentFixture'] }],
  uiMembers: ['TestBed.createComponent'],
  isolationImports: [{ module: '@angular/common/http', names: ['provideHttpClient', 'HttpClientModule'] }],
}
```

The ESLint plugin's config generator collects these from every configured framework and forbids `uiImports` and
`uiMembers` where a level has `ui: 'forbid'`, and `isolationImports` where it has `isolate: true`.

This keeps the policy and the knowledge apart: the level says *"no UI rendering here"* in framework-neutral terms, and
the adapter knows *which APIs render UI* in its framework. The ESLint plugin itself has no framework knowledge. A
Svelte adapter can declare `@testing-library/svelte`, and the existing `unit` level forbids it with no other changes.

`names` makes restrictions precise. Forbidding all of `@angular/core/testing` in unit tests would also forbid
`TestBed`, which service tests need; forbidding only `ComponentFixture` targets rendering exactly.

## Runner adapters

### Static test listing

```ts
interface RunnerAdapter { name: string; listTests?(input: { file; source }): TestCase[] }
interface TestCase { title: string; tags: string[]; line: number }
```

Test cases are listed by parsing the file, with `extractTestCases` in core, **not** by asking the runner. Each runner
adapter only supplies its vocabulary:

| Adapter | Test functions | Group functions |
|---|---|---|
| `vitest()` | `it`, `test` | `describe`, `suite` |
| `jest()` | `it`, `test`, `fit`, `xit`, `xtest` | `describe`, `fdescribe`, `xdescribe` |
| `playwright()` | `test` | none (`test.describe` is always recognised) |

`extractTestCases` walks the AST and recognises calls whose callee chain is a known function plus modifiers
(`only`, `skip`, `fixme`, `fail`, `failing`, `slow`, `todo`, `concurrent`, `sequential`, `serial`, `parallel`), so
`test.describe.serial(…)` and `it.skip(…)` work. Tags come from three places and are inherited into nested tests:

- the title: `test('checkout @critical', …)`. A tag is `@word` not preceded by a word character or `@`, so email
  addresses in titles aren't taken as tags;
- the options object: `test('checkout', { tag: '@critical' }, …)` or `{ tag: ['@a', '@b'] }` (Playwright ≥ 1.42);
- an enclosing group with a tag.

**Why not ask the runner** (`vitest list`, `playwright test --list`)?

- It requires the runner and all the app's dependencies to be installed and its config to load: browsers for
  Playwright, a working Vite pipeline for Vitest. `tsg check` would become as slow and fragile as a test run.
- It differs per runner and per version.
- The structure check should run as early as possible in CI, before anything is built.

The trade-off is that dynamically generated tests aren't seen: `it.each(table)('…')` (the callee is itself a call)
and tests created in loops. Titles that aren't string literals are recorded by their source text. For the main use, the
e2e budget and tags, this is acceptable: e2e tests for critical flows are almost always written out one by one.

### Generating runner configuration

| Function | Produces | From each level with this runner |
|---|---|---|
| `vitestProjects()` | `test.projects` entries | `name`, `include` ← `match`, `environment` ← `env`, `setupFiles` ← network guard + user files. `extends: true` |
| `jestProjects()` | `projects` entries | `displayName`, `testMatch` ← `<rootDir>/` + `match`, `testEnvironment` ← `env`, `setupFilesAfterEnv` ← network guard + user files |
| `playwrightTests()` | `testDir`, `testMatch`, `grep` | `testMatch` ← `**/` + `match`, `grep` ← `budget.requireTag` |

Notes:

- **The network guard is always first** in the setup files, and user setup files come after. For `mock-only` this
  order is required: MSW must patch `fetch` *after* the guard, so that MSW intercepts mocked requests and only
  unmocked ones fall through to the guard. See [enforcement.md](enforcement.md#ordering-with-mocking-libraries).
- **Vitest projects use `extends: true`**, so they inherit the root config's plugins (Angular's Vite plugin, path
  aliases) and coverage settings. Running all Vitest levels as projects of one process also produces one combined
  coverage report.
- **Path adjustments** reflect each runner's matching rules: Jest's `testMatch` is matched against absolute paths, so
  patterns get `<rootDir>/`. Playwright's are matched relative to `testDir`, so patterns get `**/`.
- **Escape hatches**: `test`/`perLevel`/`base` options merge extra runner options into each project, so the generator
  never blocks a setting it doesn't know about.
- **Vitest's guard setup files are separate from the runtime's.** The Vitest versions import `afterEach` from `vitest`
  so they work without `globals: true`. Jest's resolve to the runtime package's setup files, which use the global
  `afterEach` that Jest always provides.

Generation functions load `tsg.config` themselves (or accept `config`), and they are async because config loading is.
This is why the documented runner configs use `await` or an async `defineConfig`.

## Writing an adapter

- Return a plain object from a factory function and give it a unique `name`.
- Never throw from `classify` or `listTests` for unusual input; return `[]`. One odd file shouldn't fail the whole
  check.
- Give every classification a `reason` written as the end of the sentence "Classified because …".
- Prefer syntactic signals the framework itself enforces (decorators, naming rules required by tooling) over
  project-specific conventions.
- Put framework-specific workspace discovery (`angular.json`, `nx.json`) in the framework or workspace adapter, never
  in core.
- Add tests in `packages/<name>/test/` covering each classification row, as the Angular and React adapters do.

See the [core README](../packages/core/README.md#writing-adapters) for a minimal Svelte example.
