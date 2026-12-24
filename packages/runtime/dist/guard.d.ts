export type NetworkPolicy = 'deny' | 'mock-only' | 'live';
export interface BlockedRequest {
    api: string;
    url: string;
    policy: NetworkPolicy;
}
export interface NetworkGuardOptions {
    /** Hostnames that may still be reached, e.g. a local test server. */
    allowHosts?: string[];
    onBlocked?: (request: BlockedRequest) => void;
}
export declare class TestStrategyGuardNetworkError extends Error {
    readonly request: BlockedRequest;
    name: string;
    constructor(request: BlockedRequest);
}
/**
 * Block real network access for the current process.
 *
 * Sits beneath mocking libraries: MSW, nock and similar intercept first, and only
 * requests they pass through reach the guard. That makes `mock-only` safe: mocked
 * requests work, unmocked ones fail loudly.
 */
export declare function installNetworkGuard(policy: NetworkPolicy, options?: NetworkGuardOptions): () => void;
/** Requests blocked since the last call. Clears the list. */
export declare function takeBlockedRequests(): BlockedRequest[];
/**
 * Fails when requests were blocked, even if the code under test swallowed the error
 * (HTTP clients usually turn network failures into error responses). Call from `afterEach`.
 */
export declare function assertNoBlockedRequests(): void;
/** Hostnames from the comma-separated `TSG_ALLOW_HOSTS` environment variable. */
export declare function allowHostsFromEnv(env?: Record<string, string | undefined>): string[];
//# sourceMappingURL=guard.d.ts.map