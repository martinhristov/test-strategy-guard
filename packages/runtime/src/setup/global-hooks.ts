import { allowHostsFromEnv, assertNoBlockedRequests, installNetworkGuard, type NetworkPolicy } from '../guard.js';

/** For runners with global hooks (Jest, Mocha, Vitest with `globals: true`). */
export function setupWithGlobalHooks(policy: NetworkPolicy): void {
  installNetworkGuard(policy, { allowHosts: allowHostsFromEnv() });
  const hooks = globalThis as { afterEach?: (fn: () => void) => void };
  if (typeof hooks.afterEach === 'function') hooks.afterEach(() => assertNoBlockedRequests());
}
