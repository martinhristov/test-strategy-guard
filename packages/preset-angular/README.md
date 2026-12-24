# @test-strategy-guard/preset-angular

The [Test Strategy Guard](../../README.md) preset for Angular. One line in your config gives you the
recommended four-level test strategy, Angular classification, `angular.json` workspace support and the Vitest,
Jest and Playwright runner adapters.

## Install

```sh
npm i -D test-strategy-guard @test-strategy-guard/preset-angular
# optional, for the lint half of the strategy:
npm i -D @test-strategy-guard/eslint-plugin
```

Or let `npx test-strategy-guard init` write the config for you.

## Usage

```ts
// tsg.config.ts
import { defineConfig } from 'test-strategy-guard';
import angular from '@test-strategy-guard/preset-angular';

export default defineConfig({
  extends: [angular],
  coverage: { thresholds: { lines: 80, branches: 75, functions: 80, statements: 80 } },
});
```

```sh
npx tsg check
```

## What it includes

| Setting | Value |
|---|---|
| `extends` | `recommended` from core |
| `workspace` | `angularCliWorkspace()`, then `'auto'` (npm/yarn/pnpm workspaces, or a single project) |
| `frameworks` | `angular()` from [`@test-strategy-guard/adapter-framework-angular`](../adapter-framework-angular) |
| `runners` | `vitest()`, `jest()`, `playwright()` |
| `levels.unit.env` | `dom`, because `TestBed` needs a DOM even for services. Unit tests still may not render UI: the ESLint plugin forbids `TestBed.createComponent` and Testing Library there |
| `classify` | `**/app.component.ts` and `**/app.ts` are not classified; the app shell is covered by integration tests |

## The resulting strategy

| Level | Files | Env | Network | Required for |
|---|---|---|---|---|
| `unit` | `*.unit.spec.ts` | dom | denied | each service, pipe, guard, interceptor, signal store and utility |
| `component` | `*.cmp.spec.ts` | dom | denied | each component and directive |
| `integration` | `*.int.spec.ts` | dom | mocked only | at least one per app |
| `e2e` | `e2e/**/*.e2e.ts` | browser | live | at least one per app; not allowed in libraries; ≤ 20 tests, each tagged `@critical` |

Tests sit next to the file they test:

```
src/app/users/
  user-card.component.ts
  user-card.component.cmp.spec.ts
  user.service.ts
  user.service.unit.spec.ts
```

## Wiring the runners

```ts
// vitest.config.ts
import angular from '@analogjs/vite-plugin-angular';
import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => ({
  plugins: [angular()],
  test: {
    globals: true,
    projects: await vitestProjects({ setupFiles: ['src/test-setup.ts'] }),
    coverage: { provider: 'v8', include: ['src/**/*.ts'], reporter: ['text', 'json'] },
  },
}));
```

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';
import { playwrightTests } from '@test-strategy-guard/adapter-runner-playwright';

export default defineConfig({ ...(await playwrightTests()) });
```

```js
// eslint.config.js
import { createConfig } from '@test-strategy-guard/eslint-plugin';
import tseslint from 'typescript-eslint';

export default [...tseslint.configs.recommended, ...(await createConfig())];
```

To run unit, component or integration tests with Jest instead, set `runner: 'jest'` on those levels and use
`jestProjects()` from [`@test-strategy-guard/adapter-runner-jest`](../adapter-runner-jest).

## Customising

Anything in the preset can be overridden in your own config: levels are merged field by field, and later
`classify`, `rules` and `requirements` entries win.

```ts
export default defineConfig({
  extends: [angular],
  levels: { e2e: { budget: { maxTests: 40, requireTag: '@critical' } } },
  rules: { 'artifact-spec': 'warn' },
  classify: { '**/*.facade.ts': 'logic' },
});
```

See the [example Angular app](../../examples/angular-app) for a complete setup.

## License

MIT
