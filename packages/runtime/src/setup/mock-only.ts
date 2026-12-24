import { setupWithGlobalHooks } from './global-hooks.js';

// Transport-level behaviour is the same as `deny`; mocking libraries (MSW, nock) installed
// after this file intercept first, so only unmocked requests reach the guard.
setupWithGlobalHooks('mock-only');
