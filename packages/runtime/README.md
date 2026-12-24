# @test-strategy-guard/runtime

A runner-agnostic network guard for frontend tests, part of [Test Strategy Guard](../../README.md).
It enforces each test level's `network` policy while the tests run: at levels that don't allow network access,
real requests fail, and the test fails too, even when the code under test swallows the error.

Static lint rules can't see every request (a service may build its URL at runtime, a library may call `fetch`
internally), so this guard is the runtime half of the network policy.

## What it guards

- `fetch`
- `XMLHttpRequest` (jsdom, happy-dom)
- `WebSocket`
- `node:http` and `node:https` (`request` and `get`, including the ESM bindings)

## Policies

| Policy | Behaviour |
|---|---|
| `deny` | Every request is blocked |
| `mock-only` | Same transport behaviour as `deny`. Mocking libraries such as MSW and nock intercept first, so mocked requests work and only unmocked ones reach the guard and fail |
| `live` | The guard is not installed |

The guard sits beneath mocking libraries. Install it **before** MSW or nock so they wrap the guarded functions.

## Install

```sh
npm i -D @test-strategy-guard/runtime
```

Requires Node.js 20 or later. The package is CommonJS so that Jest can load it without extra configuration.

## Usage

### With the runner adapters (recommended)

You usually don't wire this package yourself. `vitestProjects()` from
[`@test-strategy-guard/adapter-runner-vitest`](../adapter-runner-vitest) and `jestProjects()` from
[`@test-strategy-guard/adapter-runner-jest`](../adapter-runner-jest) add the right setup file to every level
whose policy is `deny` or `mock-only`.

### Setup files

For runners with global `afterEach` (Jest, Mocha, Vitest with `globals: true`), add a setup file directly:

```js
// jest.config.js
module.exports = {
  setupFilesAfterEnv: ['@test-strategy-guard/runtime/setup/deny'], // or .../setup/mock-only
};
```

Each setup file installs the guard and registers an `afterEach` hook that fails the test if any request was blocked.

### Manual

```ts
import { installNetworkGuard, assertNoBlockedRequests, allowHostsFromEnv } from '@test-strategy-guard/runtime';

const restore = installNetworkGuard('deny', {
  allowHosts: ['localhost', ...allowHostsFromEnv()],
  onBlocked: (request) => console.warn('blocked', request.api, request.url),
});

afterEach(() => assertNoBlockedRequests());
afterAll(() => restore());
```

## Allowing hosts

Pass `allowHosts` to let requests to specific hostnames through, for example a local test server.
The setup files read the comma-separated `TSG_ALLOW_HOSTS` environment variable:

```sh
TSG_ALLOW_HOSTS=localhost,127.0.0.1 npx vitest
```

## API

| Export | Description |
|---|---|
| `installNetworkGuard(policy, options?)` | Installs the guard for the process and returns a `restore()` function. Calling it again with the same policy reuses the existing guard; with a different policy it replaces it |
| `assertNoBlockedRequests()` | Throws if any request was blocked since the last call, listing each one. Call it from `afterEach` |
| `takeBlockedRequests()` | Returns the requests blocked since the last call and clears the list |
| `allowHostsFromEnv(env?)` | Hostnames from `TSG_ALLOW_HOSTS` |
| `TestStrategyGuardNetworkError` | The error thrown or rejected for a blocked request. Its `request` property holds `{ api, url, policy }` |

Options: `allowHosts?: string[]`, `onBlocked?: (request) => void`.

## Why the `afterEach` check matters

HTTP clients usually turn network failures into error responses, and app code often catches them to show an
error state. A blocked request alone might then leave the test green. The guard records every blocked request,
and `assertNoBlockedRequests()` fails the test regardless of what the app did with the error.

## License

MIT
