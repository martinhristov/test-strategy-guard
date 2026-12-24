# @test-strategy-guard/eslint-plugin

ESLint rules that enforce the rules of each test level, part of [Test Strategy Guard](../../README.md).
`createConfig()` reads your `tsg.config` and generates one flat-config block per level, so the lint rules always
match the level patterns and policies you configured.

With the default strategy this means: no UI rendering in unit tests, no real HTTP client in component tests,
no mocks of internal modules in integration tests, no network mocking and only `@critical` tests in e2e,
and no focused tests anywhere.

## Install

```sh
npm i -D @test-strategy-guard/eslint-plugin
```

Requires ESLint 9 or later (flat config) and Node.js 20 or later. You also need a `tsg.config.*` (see the
[CLI](../cli)) and a parser for your test files, such as `typescript-eslint`.

## Usage

```js
// eslint.config.js
import { createConfig } from '@test-strategy-guard/eslint-plugin';
import tseslint from 'typescript-eslint';

export default [...tseslint.configs.recommended, ...(await createConfig())];
```

`createConfig()` accepts:

| Option | Description |
|---|---|
| `cwd`, `configFile` | Where to look for `tsg.config.*` |
| `config` | An already resolved config, instead of loading one |
| `severity` | `'error'` (default) or `'warn'` for every generated rule |

## What gets generated

For each level, a block named `tsg/<level>` with `files` set to the level's `match` patterns and these rules:

| Level setting | Rule |
|---|---|
| always | `tsg/no-focused-tests` |
| `ui: 'forbid'` | `tsg/no-restricted-test-apis` with the UI rendering APIs of your framework adapters |
| `isolate: true` | `tsg/no-restricted-test-apis` with the infrastructure imports of your framework adapters |
| `mocks: 'boundary-only'` | `tsg/no-internal-mocks` |
| `network: 'live'` | `tsg/no-network-mocking` |
| `budget.requireTag` | `tsg/require-test-tag` |

The forbidden APIs come from the framework adapters. For example, the Angular adapter forbids
`TestBed.createComponent` and `@testing-library/angular` where `ui: 'forbid'`, and `provideHttpClient` where
`isolate: true`. The React adapter forbids `render`/`screen` from `@testing-library/react`, `user-event`,
`react-dom/client` and `react-test-renderer` where `ui: 'forbid'`. Hooks can still be tested with `renderHook`.

## Rules

You can also use the rules by hand:

```js
import tsg from '@test-strategy-guard/eslint-plugin';

export default [
  {
    files: ['**/*.spec.ts'],
    plugins: { tsg },
    rules: { 'tsg/no-focused-tests': 'error' },
  },
];
```

### `tsg/no-focused-tests`

Disallows `.only`, `fit` and `fdescribe` on `describe`, `it`, `test`, `suite` and `context`, which silently skip the rest of the suite.

### `tsg/no-restricted-test-apis`

Disallows imports and member expressions that don't belong to a level. Type-only imports are allowed.

```js
['error', {
  level: 'unit',
  reason: 'this level tests logic without rendering UI',
  imports: [{ module: '@testing-library/react', names: ['render', 'screen'] }, { module: 'react-test-renderer' }],
  members: ['TestBed.createComponent'],
}]
```

Omit `names` to forbid the whole module.

### `tsg/no-internal-mocks`

Disallows module mocks (`vi.mock`, `vi.doMock`, `jest.mock`, `jest.doMock`, `jest.unstable_mockModule`) of internal
code. Internal means a relative or absolute path, or a specifier matching `^[@~#]/` or `^src/`.
Mock at the network boundary instead, for example with MSW.

Options: `level`, `internal` (extra regular expressions for internal specifiers), `mockFunctions` (replaces the list above).

### `tsg/no-network-mocking`

Disallows network mocking in tests that run against a live backend: `page.route`, `page.routeFromHAR`,
`page.routeWebSocket`, the same on `context`, `cy.intercept`, and imports of `msw`, `msw/node`, `msw/browser`,
`nock`, `fetch-mock` and `axios-mock-adapter`.

Options: `level`, `members`, `modules` (each replaces its default list).

### `tsg/require-test-tag`

Requires every test to carry a tag, in its title (`test('checkout @critical', …)`), in its options
(`test('checkout', { tag: '@critical' }, …)`) or on an enclosing `describe`.

Options: `tag` (required), `testFunctions` (default `['test']`).

## Relation to `tsg check`

`tsg check` enforces structure (which tests exist and where) and the e2e budget across the workspace.
This plugin enforces what happens inside each test file and gives feedback in the editor.
The [runtime guard](../runtime) catches network access that static analysis can't see.

## License

MIT
