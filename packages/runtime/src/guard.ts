import http = require('node:http');
import https = require('node:https');
import nodeModule = require('node:module');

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

export class TestStrategyGuardNetworkError extends Error {
  override name = 'TestStrategyGuardNetworkError';
  constructor(readonly request: BlockedRequest) {
    super(
      `[test-strategy-guard] ${request.api} to ${request.url} was blocked: this test level does not allow network access ` +
        `(policy "${request.policy}"). Mock the request at the network boundary, or move the test to a level that allows it.`,
    );
  }
}

interface GuardState {
  policy: NetworkPolicy;
  blocked: BlockedRequest[];
  restore: () => void;
}

// Stored on globalThis so repeated setup-file evaluation (isolated test files) reuses one guard.
const STATE_KEY = '__testStrategyGuardNetworkGuard__';
const store = globalThis as unknown as Record<string, GuardState | undefined>;

type AnyFunction = (this: unknown, ...args: unknown[]) => unknown;

/**
 * Block real network access for the current process.
 *
 * Sits beneath mocking libraries: MSW, nock and similar intercept first, and only
 * requests they pass through reach the guard. That makes `mock-only` safe: mocked
 * requests work, unmocked ones fail loudly.
 */
export function installNetworkGuard(policy: NetworkPolicy, options: NetworkGuardOptions = {}): () => void {
  const existing = store[STATE_KEY];
  if (existing) {
    if (existing.policy === policy) return existing.restore;
    existing.restore();
  }
  if (policy === 'live') return () => {};

  const allow = new Set((options.allowHosts ?? []).map((h) => h.toLowerCase()));
  const blocked: BlockedRequest[] = [];
  const restores: Array<() => void> = [];

  const isAllowed = (url: string): boolean => {
    if (allow.size === 0) return false;
    try {
      return allow.has(new URL(url).hostname.toLowerCase());
    } catch {
      return false;
    }
  };
  const block = (api: string, url: string): TestStrategyGuardNetworkError => {
    const request: BlockedRequest = { api, url, policy };
    blocked.push(request);
    options.onBlocked?.(request);
    return new TestStrategyGuardNetworkError(request);
  };

  // fetch
  const originalFetch = globalThis.fetch;
  if (typeof originalFetch === 'function') {
    globalThis.fetch = function fetch(input: string | URL | Request, init?: RequestInit) {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (isAllowed(url)) return originalFetch(input, init);
      return Promise.reject(block('fetch', url));
    } as typeof fetch;
    restores.push(() => {
      globalThis.fetch = originalFetch;
    });
  }

  // XMLHttpRequest (jsdom / happy-dom)
  const XHR = (globalThis as { XMLHttpRequest?: typeof XMLHttpRequest }).XMLHttpRequest;
  if (typeof XHR === 'function') {
    const proto = XHR.prototype as unknown as Record<'open' | 'send', AnyFunction>;
    const open = proto.open;
    const send = proto.send;
    const urls = new WeakMap<object, string>();
    proto.open = function (this: unknown, ...args: unknown[]) {
      urls.set(this as object, String(args[1]));
      return open.apply(this, args);
    };
    proto.send = function (this: unknown, ...args: unknown[]) {
      const url = urls.get(this as object) ?? '';
      if (!isAllowed(url)) throw block('XMLHttpRequest', url);
      return send.apply(this, args);
    };
    restores.push(() => {
      proto.open = open;
      proto.send = send;
    });
  }

  // WebSocket
  const globals = globalThis as unknown as Record<string, unknown>;
  const OriginalWebSocket = globals.WebSocket as (new (url: string | URL, protocols?: string | string[]) => object) | undefined;
  if (typeof OriginalWebSocket === 'function') {
    const Guarded = function (url: string | URL, protocols?: string | string[]) {
      const href = String(url);
      if (!isAllowed(href)) throw block('WebSocket', href);
      return new OriginalWebSocket(url, protocols);
    } as unknown as { prototype: unknown };
    Guarded.prototype = OriginalWebSocket.prototype;
    globals.WebSocket = Guarded;
    restores.push(() => {
      globals.WebSocket = OriginalWebSocket;
    });
  }

  // node:http / node:https
  for (const [label, mod, protocol] of [
    ['http', http, 'http:'],
    ['https', https, 'https:'],
  ] as const) {
    const target = mod as unknown as Record<'request' | 'get', AnyFunction>;
    const { request, get } = target;
    const wrap = (api: string, original: AnyFunction): AnyFunction =>
      function (this: unknown, ...args: unknown[]) {
        const url = describeHttpArgs(args, protocol);
        if (!isAllowed(url)) throw block(api, url);
        return original.apply(this, args);
      };
    target.request = wrap(`${label}.request`, request);
    target.get = wrap(`${label}.get`, get);
    restores.push(() => {
      target.request = request;
      target.get = get;
    });
  }
  nodeModule.syncBuiltinESMExports();

  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    for (const undo of restores.reverse()) undo();
    nodeModule.syncBuiltinESMExports();
    if (store[STATE_KEY]?.restore === restore) delete store[STATE_KEY];
  };
  store[STATE_KEY] = { policy, blocked, restore };
  return restore;
}

function describeHttpArgs(args: unknown[], defaultProtocol: string): string {
  const [first] = args;
  if (typeof first === 'string' || first instanceof URL) return String(first);
  if (first && typeof first === 'object') {
    const o = first as { protocol?: string; hostname?: string; host?: string; port?: number | string; path?: string };
    const host = o.hostname ?? o.host ?? 'localhost';
    return `${o.protocol ?? defaultProtocol}//${host}${o.port ? `:${o.port}` : ''}${o.path ?? '/'}`;
  }
  return '(unknown)';
}

/** Requests blocked since the last call. Clears the list. */
export function takeBlockedRequests(): BlockedRequest[] {
  return store[STATE_KEY]?.blocked.splice(0) ?? [];
}

/**
 * Fails when requests were blocked, even if the code under test swallowed the error
 * (HTTP clients usually turn network failures into error responses). Call from `afterEach`.
 */
export function assertNoBlockedRequests(): void {
  const blocked = takeBlockedRequests();
  if (blocked.length === 0) return;
  throw new Error(
    `[test-strategy-guard] ${blocked.length} network request(s) were blocked during this test:\n` +
      blocked.map((r) => `  - ${r.api} ${r.url}`).join('\n') +
      '\nMock them at the network boundary, or move the test to a level that allows network access.',
  );
}

/** Hostnames from the comma-separated `TSG_ALLOW_HOSTS` environment variable. */
export function allowHostsFromEnv(env: Record<string, string | undefined> = process.env): string[] {
  return (env.TSG_ALLOW_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
}
