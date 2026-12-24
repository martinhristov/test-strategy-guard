# @test-strategy-guard/adapter-runner-vitest

The Vitest adapter for [Test Strategy Guard](../../README.md). It does two things:

- **Lists tests** in Vitest files (with their tags) for the `level-budget` rule and `tsg explain`.
- **Generates Vitest projects** from your test levels with `vitestProjects()`, so the patterns, environments and
  network policies in `tsg.config` are exactly what Vitest runs.

```sh
npm i -D @test-strategy-guard/adapter-runner-vitest
```

Requires Node.js 20 or later. `vitestProjects()` needs Vitest 3.2 or later (an optional peer dependency).

## Generating Vitest projects

```ts
// vitest.config.ts
import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => ({
  test: {
    projects: await vitestProjects(),
    coverage: { provider: 'v8', reporter: ['text', 'json'] },
  },
}));
```

Every level with `runner: 'vitest'` becomes one project:

| Level setting | Vitest option |
|---|---|
| level name | `test.name` |
| `match` | `test.include` |
| `env: 'dom'` / `'node'` | `test.environment`: `jsdom` (or `domEnvironment`) / `node` |
| `network: 'deny'` / `'mock-only'` | a setup file from [`@test-strategy-guard/runtime`](../runtime) that blocks real requests and fails the test if any were attempted |

Each project has `extends: true`, so it inherits your root config (plugins, aliases, coverage). Running all levels
in one Vitest process also gives you one combined coverage report for `tsg coverage`.

Run one level with `npx vitest --project unit`.

### Options

```ts
await vitestProjects({
  domEnvironment: 'happy-dom',
  setupFiles: ['src/test-setup.ts'],                    // every level, or { integration: ['src/msw.ts'] }
  test: { integration: { testTimeout: 10_000 } },       // extra test options per level
});
```

| Option | Description |
|---|---|
| `cwd`, `configFile` | Where to look for `tsg.config.*` |
| `config` | An already resolved config, instead of loading one |
| `domEnvironment` | Environment for `env: 'dom'` levels. Default: `jsdom` |
| `setupFiles` | Extra setup files for every level, or a map from level name to files. They run **after** the network guard, which is the order MSW needs for `mock-only` |
| `test` | Extra Vitest `test` options per level name |

### Setup files on their own

If you configure Vitest yourself, use the setup files directly. They import `afterEach` from `vitest`, so they
work without `globals: true`:

```ts
setupFiles: ['@test-strategy-guard/adapter-runner-vitest/setup/deny'] // or .../setup/mock-only
```

Requests to hosts listed in the `TSG_ALLOW_HOSTS` environment variable (comma-separated) are let through.

## Test listing

```ts
import { vitest } from '@test-strategy-guard/adapter-runner-vitest';

export default defineConfig({ runners: [vitest()] });
```

Recognises `it` and `test` as tests and `describe` and `suite` as groups, with modifiers such as `.skip`,
`.only`, `.todo` and `.concurrent`. Tags come from titles (`'logs in @critical'`), `{ tag }` options and
enclosing groups. Listing is static, so parameterised tests (`it.each(table)(…)`) are not counted.
The framework presets already include this adapter.

## API

| Export | Description |
|---|---|
| `vitest()` (also the default export) | The runner adapter, named `vitest` |
| `vitestProjects(options?)` | `Promise<VitestProject[]>` for `test.projects` |
| `./setup/deny`, `./setup/mock-only` | Setup files that install the network guard |

## License

MIT
