# @test-strategy-guard/adapter-runner-playwright

The Playwright adapter for [Test Strategy Guard](../../README.md). It does two things:

- **Lists e2e tests** and their tags, so the `level-budget` rule can enforce the test budget (20 tests by default)
  and the required tag (`@critical` by default).
- **Generates the test selection** for `playwright.config.ts` with `playwrightTests()`, so Playwright runs exactly
  the files and tags your e2e level defines.

```sh
npm i -D @test-strategy-guard/adapter-runner-playwright
```

Requires Node.js 20 or later.

## Generating the test selection

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';
import { playwrightTests } from '@test-strategy-guard/adapter-runner-playwright';

export default defineConfig({
  ...(await playwrightTests()),
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4200' },
});
```

From every level with `runner: 'playwright'`, `playwrightTests()` returns:

| Field | Value |
|---|---|
| `testDir` | The `cwd` option, or the current directory |
| `testMatch` | The levels' `match` patterns, prefixed with `**/` |
| `grep` | A regular expression for the levels' `budget.requireTag`, when set |

With the recommended strategy that is `testMatch: ['**/e2e/**/*.e2e.{ts,js}']` and `grep: /@critical/`.

### Options

| Option | Description |
|---|---|
| `cwd`, `configFile` | Where to look for `tsg.config.*`; `cwd` is also the `testDir` |
| `config` | An already resolved config, instead of loading one |
| `level` | Only this level, regardless of its runner |

## Test listing

```ts
import { playwright } from '@test-strategy-guard/adapter-runner-playwright';

export default defineConfig({ runners: [playwright()] });
```

Recognises `test` (with modifiers such as `.skip`, `.fixme`, `.slow`) and `test.describe` groups. Tags come from
titles (`test('checkout @critical', …)`), Playwright's `{ tag: '@critical' }` option and enclosing
`test.describe` blocks. The framework presets already include this adapter.

## Related

E2E tests run against a live backend, so the recommended strategy sets `network: 'live'` for this level.
[`@test-strategy-guard/eslint-plugin`](../eslint-plugin) then forbids `page.route`, `context.route`, MSW and
similar network mocking in e2e files, and requires the tag in each test.

## API

| Export | Description |
|---|---|
| `playwright()` (also the default export) | The runner adapter, named `playwright` |
| `playwrightTests(options?)` | `Promise<{ testDir, testMatch, grep? }>` for `playwright.config` |

## License

MIT
