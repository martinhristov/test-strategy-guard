"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const global_hooks_js_1 = require("./global-hooks.js");
// Transport-level behaviour is the same as `deny`; mocking libraries (MSW, nock) installed
// after this file intercept first, so only unmocked requests reach the guard.
(0, global_hooks_js_1.setupWithGlobalHooks)('mock-only');
//# sourceMappingURL=mock-only.js.map