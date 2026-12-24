import http from 'node:http';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

// The runtime is CommonJS (so Jest can load it); load the build through Node directly.
const require = createRequire(import.meta.url);
const runtime = require('../dist/index.js') as typeof import('../src/index.js');

describe('installNetworkGuard', () => {
  let restore: (() => void) | undefined;
  afterEach(() => {
    restore?.();
    restore = undefined;
  });

  it('blocks fetch and records the request', async () => {
    restore = runtime.installNetworkGuard('deny');
    await expect(fetch('https://api.example.com/users')).rejects.toThrow(/fetch to https:\/\/api\.example\.com\/users was blocked/);
    expect(() => runtime.assertNoBlockedRequests()).toThrow(/1 network request/);
    expect(runtime.takeBlockedRequests()).toEqual([]);
  });

  it('blocks node:http', () => {
    restore = runtime.installNetworkGuard('deny');
    expect(() => http.get('http://example.com/x')).toThrow(runtime.TestStrategyGuardNetworkError);
    expect(() => http.request({ hostname: 'example.com', path: '/y' })).toThrow(/http:\/\/example\.com\/y/);
    runtime.takeBlockedRequests();
  });

  it('lets allowed hosts through', async () => {
    const server = http.createServer((_req, res) => res.end('ok'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as { port: number };
    try {
      restore = runtime.installNetworkGuard('deny', { allowHosts: ['127.0.0.1'] });
      const res = await fetch(`http://127.0.0.1:${port}/`);
      expect(await res.text()).toBe('ok');
      expect(runtime.takeBlockedRequests()).toEqual([]);
    } finally {
      server.close();
    }
  });

  it('restores the original functions', async () => {
    const originalFetch = globalThis.fetch;
    const originalGet = http.get;
    runtime.installNetworkGuard('deny')();
    expect(globalThis.fetch).toBe(originalFetch);
    expect(http.get).toBe(originalGet);
  });

  it('does nothing for live tests', () => {
    const originalFetch = globalThis.fetch;
    restore = runtime.installNetworkGuard('live');
    expect(globalThis.fetch).toBe(originalFetch);
  });

  it('reads allowed hosts from the environment', () => {
    expect(runtime.allowHostsFromEnv({ TSG_ALLOW_HOSTS: 'localhost, 127.0.0.1 ,' })).toEqual(['localhost', '127.0.0.1']);
  });
});
