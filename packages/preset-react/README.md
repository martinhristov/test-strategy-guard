# @test-strategy-guard/preset-react

The [Test Strategy Guard](../../README.md) preset for React. One line in your config gives you the recommended
four-level test strategy, React classification and the Vitest, Jest and Playwright runner adapters.

## Install

```sh
npm i -D test-strategy-guard @test-strategy-guard/preset-react
# optional, for the lint half of the strategy:
npm i -D @test-strategy-guard/eslint-plugin
```

Or let `npx test-strategy-guard init` write the config for you.

## Usage

```ts
// tsg.config.ts
import { defineConfig } from 'test-strategy-guard';
import react from '@test-strategy-guard/preset-react';

export default defineConfig({
  extends: [react],
  coverage: { thresholds: { lines: 90, branches: 85 } },
});
```

```sh
npx tsg check
```

## What it includes

| Setting | Value |
|---|---|
| `extends` | `recommended` from core |
| `workspace` | `'auto'` (npm/yarn/pnpm workspaces, or a single project) |
| `frameworks` | `react()` from [`@test-strategy-guard/adapter-framework-react`](../adapter-framework-react) |
| `runners` | `vitest()`, `jest()`, `playwright()` |
| `levels.unit.env` | `dom`, because hooks are unit-tested with `renderHook`. `render` and `screen` stay forbidden at this level through the ESLint plugin |
| `classify` | `**/App.{tsx,jsx}` is not classified; the root component is covered by integration tests |

## The resulting strategy

| Level | Files | Env | Network | Required for |
|---|---|---|---|---|
| `unit` | `*.unit.spec.{ts,tsx}` | dom | denied | each hook and utility |
| `component` | `*.cmp.spec.{ts,tsx}` | dom | denied | each component |
| `integration` | `*.int.spec.{ts,tsx}` | dom | mocked only | at least one per app |
| `e2e` | `e2e/**/*.e2e.ts` | browser | live | at least one per app; not allowed in libraries; ≤ 20 tests, each tagged `@critical` |

Tests sit next to the file they test, or in a sibling `__tests__` directory:

```
src/components/
  Button.tsx
  Button.cmp.spec.tsx
  useToggle.ts
  useToggle.unit.spec.ts
```

### Apps and libraries

A project is a library when its `package.json` has `exports`, `main` or `module`, and an app otherwise. Libraries
don't need integration tests and may not contain e2e tests. To be explicit, set `"tsg": { "type": "app" }` in
`package.json` or use `projects` in the config.

## Wiring the runners

```ts
// vitest.config.ts
import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => ({
  test: {
    projects: await vitestProjects(),
    coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], reporter: ['text', 'json'] },
  },
}));
```

```js
// eslint.config.js
import { createConfig } from '@test-strategy-guard/eslint-plugin';
import tseslint from 'typescript-eslint';

export default [...tseslint.configs.recommended, ...(await createConfig())];
```

For apps, use `playwrightTests()` from [`@test-strategy-guard/adapter-runner-playwright`](../adapter-runner-playwright)
in `playwright.config.ts`. To run tests with Jest instead of Vitest, set `runner: 'jest'` on the levels and use
`jestProjects()` from [`@test-strategy-guard/adapter-runner-jest`](../adapter-runner-jest).

## Customising

Anything in the preset can be overridden in your own config: levels are merged field by field, and later
`classify`, `rules` and `requirements` entries win.

```ts
export default defineConfig({
  extends: [react],
  rules: { 'artifact-spec': 'warn' },
  classify: { '**/routes.tsx': 'none' },
});
```

See the [example React library](../../examples/react-lib) for a complete setup.

## License

MIT
