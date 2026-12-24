# Static and runtime enforcement

`tsg check` can see which tests exist and where. It can't see what happens inside a test. Two more layers cover that:
the ESLint plugin, which reads each test file, and the runtime guard, which watches the network while tests run.
Coverage is the last layer, measured once across all levels.

## ESLint plugin

Source: [`packages/eslint-plugin/src`](../packages/eslint-plugin/src).

### Why ESLint

The per-level rules are about what a test file imports and calls: "no `@testing-library/react` `render` in unit
tests", "no `vi.mock('./user.service')` in integration tests". ESLint was chosen for these instead of building them
into `tsg check` because:

- **Feedback in the editor.** A developer sees the violation while typing, not in CI ten minutes later.
- **Existing infrastructure.** Teams already run ESLint in CI, pre-commit hooks and editors. Disable comments, caching,
  `--fix` plumbing and output formats come for free.
- **The rules are per file.** That is exactly what ESLint does well. The cross-file questions (does this artifact
  have a test anywhere?) stay in `tsg check`, which sees the whole workspace.

### Generated, not hand-written, config

```js
export default [...tseslint.configs.recommended, ...(await createConfig())];
```

`createConfig()` loads `tsg.config` and emits one flat-config block per level:

```js
{ name: 'tsg/plugin', plugins: { tsg } },
{ name: 'tsg/unit', files: ['**/*.unit.spec.{ts,tsx,js,jsx}'], rules: {
    'tsg/no-focused-tests': 'error',
    'tsg/no-restricted-test-apis': ['error', { level: 'unit', imports: [...], members: [...], reason: '…' }],
}},
{ name: 'tsg/e2e', files: ['**/e2e/**/*.e2e.{ts,js}'], rules: {
    'tsg/no-focused-tests': 'error', 'tsg/no-network-mocking': [...], 'tsg/require-test-tag': [...],
}},
```

| Level setting | Generated rule |
|---|---|
| always | `no-focused-tests` |
| `ui: 'forbid'` | `no-restricted-test-apis` with all frameworks' `uiImports` and `uiMembers` |
| `isolate: true` | `no-restricted-test-apis` with all frameworks' `isolationImports` |
| `mocks: 'boundary-only'` | `no-internal-mocks` |
| `network: 'live'` | `no-network-mocking` |
| `budget.requireTag` | `require-test-tag` |

Generating the blocks means the ESLint `files` globs are the level patterns, always. If a hand-written ESLint config
had `files: ['**/*.spec.ts']` while a level used `*.unit.spec.ts`, rules would apply to the wrong files without
any error. Level patterns are prefixed with `**/` because ESLint resolves `files` relative to its config file, while
level patterns are relative to each project root.

Flat config (ESLint ≥ 9) is required, because only flat config lets a plugin return config blocks as plain data.

### The rules

The rules are written to be useful by hand too, with options for everything the generator sets. All match on
**syntax** (member-expression paths and import specifiers) and never use type information, so they work with any
parser and need no `parserOptions.project`.

| Rule | Design notes |
|---|---|
| `no-restricted-test-apis` | Generic: a list of modules (optionally specific named imports) and member paths. **Type-only imports are allowed**: importing `ComponentFixture` as a type renders nothing. The `reason` is put into the message, so the developer learns the policy, not just the ban |
| `no-internal-mocks` | Flags `vi.mock` / `jest.mock` (and variants) whose specifier is relative, absolute, or looks like an alias (`@/`, `~/`, `#/`, `src/`). Package mocks are allowed. Mocking `axios` at the boundary is fine, mocking `./user.service` defeats an integration test. Also handles `vi.mock(import('./x'))` |
| `no-network-mocking` | Flags Playwright `page.route`/`context.route` (and HAR/WebSocket variants), `cy.intercept`, and imports of MSW, nock, fetch-mock and axios-mock-adapter. Matches the last two path segments, so `this.page.route(…)` in page objects is caught too |
| `require-test-tag` | Same tag sources as core's test listing: title, `{ tag }` option, enclosing `describe`, so the linter and the budget check agree on what counts as tagged |
| `no-focused-tests` | `.only`, `fit`, `fdescribe`. Applied at every level, because a focused test silently skips the rest of the suite in CI |

Syntactic matching misses aliased imports (`const r = render; r(…)`) and re-exports through a local test-utils
module. That is accepted: the rules are guard rails for normal code, not a sandbox, and the runtime guard covers the
most important case (network) independently.

## Runtime network guard

Source: [`packages/runtime/src/guard.ts`](../packages/runtime/src/guard.ts).

### Why a runtime layer

Static rules can only see network calls written in the test file. Real requests usually come from somewhere else: a
service under test, an HTTP client library, a third-party SDK. A component test that accidentally hits a real API is
slow and flaky, and it may pass on a developer's machine and fail in CI. The only reliable place to catch it is the
network call itself.

### How it works

`installNetworkGuard(policy, options)` replaces the transport functions of the current process:

| API | Behaviour when blocked |
|---|---|
| `globalThis.fetch` | Returns a rejected promise, as a real network error would |
| `XMLHttpRequest.prototype.open` / `send` | `open` records the URL per instance (in a `WeakMap`), `send` throws |
| `globalThis.WebSocket` | Constructor throws. `prototype` is preserved so `instanceof` checks still work |
| `node:http` / `node:https` `request` and `get` | Throws. The URL is reconstructed from string, `URL` or options-object arguments for the error message |

Every blocked request is recorded as `{ api, url, policy }` and passed to `onBlocked`. A
`TestStrategyGuardNetworkError` is thrown that says what was blocked, which policy blocked it, and what to do ("Mock
the request at the network boundary, or move the test to a level that allows it").

Patching is done on the transport primitives because everything else (axios, Angular's `HttpClient`, `ky`, SDKs)
is built on them. One guard covers every client without knowing about any of them.

### The `afterEach` assertion

Blocking alone isn't enough. HTTP clients turn network errors into error responses, and well-written app code catches
them and shows an error state. The blocked request then produces a green test that verified the error path by
accident.

So the guard also **records** each block, and the setup files register:

```ts
afterEach(() => assertNoBlockedRequests());
```

which fails the test if anything was blocked during it, whatever the app did with the error. `takeBlockedRequests()`
reads and clears the list, so each test is judged only on its own requests.

### Ordering with mocking libraries

`mock-only` (integration tests) must allow requests mocked by MSW or nock and block everything else. The guard
doesn't detect mocks. It relies on **install order**:

```mermaid
sequenceDiagram
  participant App as app code
  participant MSW as MSW (patched fetch, installed second)
  participant G as guard (patched fetch, installed first)
  participant Net as real network
  App->>MSW: fetch('/api/users')
  alt handler matches
    MSW-->>App: mocked response
  else no handler
    MSW->>G: passthrough to the fetch it wrapped
    G-->>App: TestStrategyGuardNetworkError (recorded)
  end
  Note over G,Net: never reached
```

The guard is installed first. MSW then wraps the already-guarded `fetch`. Mocked requests never reach the guard, and
unmocked ones fall through to it and fail. Transport-level behaviour of `mock-only` is therefore identical to `deny`.
The difference is only which setup file is used, which documents intent and leaves room for the two to diverge
later. `vitestProjects()` and `jestProjects()` always place the guard before user setup files to guarantee this order.

### Process-wide state

The guard's state is stored on `globalThis` under a private key, not in a module variable. Test runners may evaluate
setup files once per test file, in fresh module registries but in the same worker. With module-level state, each
evaluation would wrap the already-wrapped functions again. With global state:

- installing the same policy again returns the existing `restore` and does nothing;
- installing a different policy restores the old guard first;
- `restore()` is idempotent and undoes patches in reverse order.

`node:module`'s `syncBuiltinESMExports()` is called after patching and after restoring. Without it, code that does
`import { request } from 'node:http'` (ESM named imports of built-ins) would keep the unpatched function.

### Allowing hosts

`allowHosts` (or the `TSG_ALLOW_HOSTS` environment variable, comma-separated, read by the setup files) lets specific
hostnames through, for example a local mock server. Matching is on hostname only, case-insensitive. An environment
variable rather than a config option, because the setup files run inside the test process, where loading
`tsg.config` would be slow and isn't otherwise needed.

### Why CommonJS and no dependencies

The runtime is the only package compiled to CommonJS. Jest loads `setupFilesAfterEnv` through its own module system,
which handles CommonJS without transforms. ESM setup files require experimental flags. The package has **no
dependencies**, because it runs in every test worker of every level and any dependency would load there too. It can't
depend on core, which pulls in TypeScript, jiti and globbing.

### Limits

- Not intercepted: `node:net`/`node:tls` sockets, `undici`'s own API (`undici.request`), `http2`, child processes,
  and requests made from a real browser (Playwright tests run with `network: 'live'` anyway).
- `XMLHttpRequest.send` throws synchronously, unlike a real XHR network failure, which fires `error`. Code that
  doesn't expect a throw may fail in a way different from production. It still fails, and the `afterEach` assertion
  explains why.

## Combined coverage

Source: [`packages/core/src/coverage.ts`](../packages/core/src/coverage.ts),
[`packages/cli/src/commands/coverage.ts`](../packages/cli/src/commands/coverage.ts).

### Why combine

Coverage measured per runner or per level is misleading in both directions. A team with 60% unit and 50% component
coverage might have 85% combined, or 62%, depending on overlap. Per-level thresholds also push the wrong behaviour:
writing unit tests for code that an integration test already exercises well, just to move the unit number.

The strategy says *which kind* of test each artifact gets. Coverage should then answer only one question: "is the
code, taken as a whole, exercised?" That is a single number over all levels, so `tsg coverage` measures once, on the
merged result.

### How

1. Glob `coverage.input` (or `--input`) relative to the workspace root, ignoring `node_modules`.
2. Merge every Istanbul `coverage-final.json` with `istanbul-lib-coverage`'s `CoverageMap.merge`, which unions hit
   counts per statement, branch and function across reports.
3. Optionally write the merged map (`--output`) for other tools such as an HTML reporter.
4. Compute totals for lines, statements, functions and branches, and compare each with its threshold.

Istanbul JSON is the common format: Vitest (both `v8` and `istanbul` providers, with the `json` reporter), Jest, `nyc`
and most others emit it. Merging works only when reports use the same absolute file paths, which is the case when
all levels run from the same checkout.

E2E coverage is normally not included, because Playwright runs against a deployed app. The default `input` glob picks
up whatever is under `coverage/`, and teams that instrument e2e builds can add those reports to `coverage.input`.

No input files is a `ConfigError` (exit 2), not a pass. A coverage gate that passes because the reports went missing
would hide a broken pipeline.
