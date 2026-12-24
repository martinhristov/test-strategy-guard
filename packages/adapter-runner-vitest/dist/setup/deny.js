import { allowHostsFromEnv, assertNoBlockedRequests, installNetworkGuard } from '@test-strategy-guard/runtime';
import { afterEach } from 'vitest';
installNetworkGuard('deny', { allowHosts: allowHostsFromEnv() });
afterEach(() => {
    assertNoBlockedRequests();
});
//# sourceMappingURL=deny.js.map