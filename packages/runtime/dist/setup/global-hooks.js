"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupWithGlobalHooks = setupWithGlobalHooks;
const guard_js_1 = require("../guard.js");
/** For runners with global hooks (Jest, Mocha, Vitest with `globals: true`). */
function setupWithGlobalHooks(policy) {
    (0, guard_js_1.installNetworkGuard)(policy, { allowHosts: (0, guard_js_1.allowHostsFromEnv)() });
    const hooks = globalThis;
    if (typeof hooks.afterEach === 'function')
        hooks.afterEach(() => (0, guard_js_1.assertNoBlockedRequests)());
}
//# sourceMappingURL=global-hooks.js.map