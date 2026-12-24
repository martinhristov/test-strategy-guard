# @test-strategy-guard/adapter-runner-jest

The Jest adapter for [Test Strategy Guard](../../README.md). It does two things:

- **Lists tests** in Jest files (with their tags) for the `level-budget` rule and `tsg explain`.
- **Generates Jest projects** from your test levels with `jestProjects()`, so the patterns, environments and
  network policies in `tsg.config` are exactly what Jest runs.

```sh
npm i -D @test-strategy-guard/adapter-runner-jest
```

Requires Node.js 20 or later. Install `jest-environment-jsdom` (or another DOM environment) yourself if you have
`env: 'dom'` levels.

## Using Jest for your levels

The recommended strategy runs `unit`, `component` and `integration` with Vitest. To use Jest, set the runner
on those levels:

```ts
// tsg.config.ts
import { defineConfig } from 'test-strategy-guard';
import angular from '@test-strategy-guard/preset-angular';

export default defineConfig({
  extends: [angular],
  levels: {
    unit: { runner: 'jest' },
    component: { runner: 'jest' },
    integration: { runner: 'jest' },
  },
});
```

The framework presets already include the `jest()` runner adapter. Without a preset, add it under `runners`.

## Generating Jest projects

```js
// jest.config.mjs
import { jestProjects } from '@test-strategy-guard/adapter-runner-jest';

export default {
  projects: await jestProjects({
    base: { preset: 'ts-jest' },
  }),
};
```

Every level with `runner: 'jest'` becomes one project:

| Level setting | Jest option |
|---|---|
| level name | `displayName` |
| `match` | `testMatch`, prefixed with `<rootDir>/` |
| `env: 'dom'` / otherwise | `testEnvironment`: `jsdom` (or `domEnvironment`) / `node` |
| `network: 'deny'` / `'mock-only'` | a `setupFilesAfterEnv` entry from [`@test-strategy-guard/runtime`](../runtime) that blocks real requests and fails the test if any were attempted |

Run one level with `npx jest --selectProjects unit`.

### Options

| Option | Description |
|---|---|
| `cwd`, `configFile` | Where to look for `tsg.config.*` |
| `config` | An already resolved config, instead of loading one |
| `domEnvironment` | Environment for `env: 'dom'` levels. Default: `jsdom` |
| `base` | Options merged into every project (`preset`, `transform`, `moduleNameMapper`, …). Its `setupFilesAfterEnv` run **after** the network guard |
| `perLevel` | Extra options per level name, merged over `base` |

Requests to hosts listed in the `TSG_ALLOW_HOSTS` environment variable (comma-separated) are let through.

## Test listing

Recognises `it`, `test`, `fit`, `xit` and `xtest` as tests and `describe`, `fdescribe` and `xdescribe` as groups,
with modifiers such as `.skip`, `.only`, `.todo` and `.failing`. Tags come from titles (`'logs in @critical'`),
`{ tag }` options and enclosing groups. Listing is static, so parameterised tests (`it.each(table)(…)`) are not counted.

## API

| Export | Description |
|---|---|
| `jest()` (also the default export) | The runner adapter, named `jest` |
| `jestProjects(options?)` | `Promise<object[]>` for Jest's `projects` |

## License

MIT
