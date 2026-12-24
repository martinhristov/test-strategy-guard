import { allowHostsFromEnv, assertNoBlockedRequests, installNetworkGuard } from '@test-strategy-guard/runtime';
import { afterEach } from 'vitest';
// MSW and similar libraries set up later intercept first; only unmocked requests reach the guard.
installNetworkGuard('mock-only', { allowHosts: allowHostsFromEnv() });
afterEach(() => {
    assertNoBlockedRequests();
});
//# sourceMappingURL=mock-only.js.map