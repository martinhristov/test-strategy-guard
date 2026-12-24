# @test-strategy-guard/adapter-framework-angular

The Angular adapter for [Test Strategy Guard](../../README.md). It tells components, services, pipes, guards
and utilities apart so Test Strategy Guard knows which test each file needs, and it reads Angular CLI workspaces
from `angular.json`.

Most projects get this adapter through [`@test-strategy-guard/preset-angular`](../preset-angular).
Install it directly when you build your own config or preset.

```sh
npm i -D @test-strategy-guard/adapter-framework-angular
```

Requires Node.js 20 or later and TypeScript 5 or later (a peer dependency, used to parse your sources).

## Usage

```ts
// tsg.config.ts
import { defineConfig, recommended } from 'test-strategy-guard';
import { angular, angularCliWorkspace } from '@test-strategy-guard/adapter-framework-angular';
import { vitest } from '@test-strategy-guard/adapter-runner-vitest';
import { playwright } from '@test-strategy-guard/adapter-runner-playwright';

export default defineConfig({
  extends: [recommended],
  workspace: [angularCliWorkspace(), 'auto'],
  frameworks: [angular()],
  runners: [vitest(), playwright()],
});
```

## Classification

Only `.ts` files are classified, and only top-level declarations are considered.

| Construct | Kind |
|---|---|
| Class with `@Component` or `@Directive` | `ui` |
| Class with `@Injectable` or `@Pipe` | `logic` |
| Exported function typed `CanActivateFn`, `CanActivateChildFn`, `CanDeactivateFn`, `CanMatchFn`, `ResolveFn` or `HttpInterceptorFn` | `logic` |
| Exported function whose name ends in `Guard`, `Interceptor` or `Resolver` | `logic` |
| Exported `signalStore(...)` or `createInjectable(...)` | `logic` |
| Other exported functions, in a file without decorated classes | `util` |

A file can produce several kinds (for example a component and a helper function), and each kind has its own
test requirement. With the recommended strategy, `ui` needs a `*.cmp.spec.ts` and `logic`/`util` need a
`*.unit.spec.ts` next to the file.

### Ignored files

By default the adapter never classifies bootstrap and wiring files:

```
**/main.ts  **/main.server.ts  **/server.ts  **/polyfills.ts
**/*.routes.ts  **/*.routes.server.ts  **/app.config.ts  **/app.config.*.ts
**/*.module.ts  **/environment*.ts  **/environments/**
**/public-api.ts  **/public_api.ts
```

Pass `ignore` to replace this list (it does not extend it). The defaults are exported as `DEFAULT_ANGULAR_IGNORE`:

```ts
import { angular, DEFAULT_ANGULAR_IGNORE } from '@test-strategy-guard/adapter-framework-angular';

angular({ ignore: [...DEFAULT_ANGULAR_IGNORE, '**/*.config.ts'] });
```

To override a single file, add `// tsg-kind: util` (or `none`) to it, or use `classify` in the config.

## Project detection

- **Detection:** the adapter applies to projects that depend on `@angular/core` (the project's or the workspace root's dependencies).
- **Project type:** a project with an `ng-package.json` is a library.

## Testing APIs for the ESLint plugin

The adapter tells [`@test-strategy-guard/eslint-plugin`](../eslint-plugin) which APIs belong to which level:

| Setting | Forbidden APIs |
|---|---|
| `ui: 'forbid'` (unit tests) | `@testing-library/angular`, `ComponentFixture` and `ComponentFixtureAutoDetect` from `@angular/core/testing`, `TestBed.createComponent` |
| `isolate: true` (component tests) | `provideHttpClient` and `HttpClientModule` from `@angular/common/http` |

`TestBed` itself stays allowed in unit tests, so services can still be tested with dependency injection.

## Workspace adapter: `angularCliWorkspace()`

Reads `projects` from `angular.json` at the workspace root. Each entry becomes a project rooted at its `root`,
typed `lib` when `projectType` is `library` and `app` otherwise. Put it before `'auto'` so plain npm workspaces
still work when there is no `angular.json`.

## API

| Export | Description |
|---|---|
| `angular(options?)` (also the default export) | The framework adapter. Options: `ignore` |
| `classifyAngular(file, source)` | The classifier on its own, returning `Classification[]` |
| `angularCliWorkspace()` | Workspace adapter for `angular.json` |
| `DEFAULT_ANGULAR_IGNORE` | The default ignore globs |

## License

MIT
