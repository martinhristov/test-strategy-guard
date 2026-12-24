# test-strategy-guard

The command-line interface of [Test Strategy Guard](../../README.md). It checks a frontend codebase against
your test strategy: every test file belongs to exactly one test level, every component, service and utility
has the test its kind requires, each project has the levels its type requires, and coverage is measured
across all levels.

The package also re-exports the whole [`@test-strategy-guard/core`](../core) API, so config files only need
to import from `test-strategy-guard`.

## Install

```sh
npm i -D test-strategy-guard
# plus a preset for your framework, for example:
npm i -D @test-strategy-guard/preset-angular   # or @test-strategy-guard/preset-react
```

Requires Node.js 20 or later and TypeScript 5 or later (a peer dependency, used to parse your sources).

The package installs two equivalent binaries: `test-strategy-guard` and the short alias `tsg`. Use the full
name with `npx` before the package is installed, because `npx tsg` would fetch an unrelated package.

## Quick start

```sh
npx test-strategy-guard init   # detects Angular or React and writes tsg.config.ts
npx tsg check
```

`init` writes a config like this:

```ts
// tsg.config.ts
import { defineConfig } from 'test-strategy-guard';
import angular from '@test-strategy-guard/preset-angular';

export default defineConfig({
  extends: [angular],
  coverage: { thresholds: { lines: 80, branches: 75, functions: 80, statements: 80 } },
  exemptions: [{ path: 'src/legacy/**', reason: 'TICKET-123', expires: '2027-03-01' }],
});
```

The config is looked up as `tsg.config.{ts,mts,js,mjs,cjs}` in the current directory and then in its parents.
TypeScript configs are loaded directly; no build step is needed.

## Commands

Every command accepts `--cwd <dir>` (directory to run in), `--config <file>` (explicit config file) and `-h, --help`.

### `tsg check`

Runs all rules against the workspace and prints the problems.

```
src/app/users/user-card.component.ts
  5     error  UI component "UserCardComponent" has no component test.  artifact-spec
               Add user-card.component.cmp.spec.ts next to it. Classified because class UserCardComponent has @Component.

✖ tsg: 1 problem (1 error, 0 warnings) in 1 project, 5 artifacts, 8 test files
```

| Option | Description |
|---|---|
| `--reporter <name>` | `pretty` (default), `json`, or `github` (GitHub Actions annotations on the pull request) |
| `--update-baseline` | Record all current violations in the baseline file. Later runs report only new ones |
| `--no-baseline` | Ignore the baseline file and report everything |
| `--max-warnings <n>` | Fail when there are more than `n` warnings |

### `tsg explain <file>`

Shows how Test Strategy Guard sees one file: its project and project type, the detected frameworks, the kind
the file was classified as and why, and which required tests exist or are missing. For a test file it shows
the level, the level's policy (environment, network, UI, mocks) and the tests it contains with their tags.
If a file is not classified, it says why (outside `sources.include`, excluded by a glob, ignored by an
adapter, or a `classify` override).

```sh
npx tsg explain src/app/users/user-card.component.ts
```

### `tsg coverage`

Merges the Istanbul `coverage-final.json` reports of every level and checks `coverage.thresholds` once,
on the combined result.

| Option | Description |
|---|---|
| `--input <glob>` | Reports to merge. Repeatable. Default: `coverage.input` from the config, which defaults to `coverage/**/coverage-final.json` |
| `--output <file>` | Also write the merged coverage map as Istanbul JSON |

### `tsg init`

Writes `tsg.config.ts` and prints the next setup steps (Vitest projects, ESLint config).

| Option | Description |
|---|---|
| `--preset <name>` | `angular`, `react` or `none`. Default: detected from the dependencies of the root and workspace `package.json` files |
| `--force` | Overwrite an existing `tsg.config.ts` |

### Exit codes

| Code | Meaning |
|---|---|
| `0` | No errors, and warnings within `--max-warnings` |
| `1` | Rule errors, too many warnings, coverage below a threshold, or `explain` on a file outside every project |
| `2` | Invalid usage or config (unknown option, reporter or preset; config not found or invalid) |

## Adopting on an existing codebase

```sh
npx tsg check --update-baseline
```

This records the current violations in `.tsg-baseline.json` (configurable with `baseline` in the config).
Commit the file; later runs report only new violations. Fixed violations simply stop matching, so rerun
`--update-baseline` from time to time to shrink the file.

For violations you mean to fix by a date, prefer an `exemption` with `reason` and `expires`: once the date
passes, the `exemption-expired` rule reports it.

## CI

```yaml
- run: npx tsg check --reporter github
- run: npx vitest run --coverage
- run: npx tsg coverage
```

## Programmatic use

Everything from `@test-strategy-guard/core` is available:

```ts
import { runCheck } from 'test-strategy-guard';

const { diagnostics } = await runCheck({ cwd: process.cwd() });
```

See the [core README](../core) for the API.

## Related packages

- [`@test-strategy-guard/preset-angular`](../preset-angular), [`@test-strategy-guard/preset-react`](../preset-react): ready-made configs
- [`@test-strategy-guard/eslint-plugin`](../eslint-plugin): per-level lint rules
- [`@test-strategy-guard/runtime`](../runtime): network guard for test runs
- [`@test-strategy-guard/adapter-runner-vitest`](../adapter-runner-vitest), [`-jest`](../adapter-runner-jest), [`-playwright`](../adapter-runner-playwright): runner configs generated from the same config

## License

MIT
