import { loadConfig, toArray, } from '@test-strategy-guard/core';
import { noFocusedTests } from './rules/no-focused-tests.js';
import { noInternalMocks } from './rules/no-internal-mocks.js';
import { noNetworkMocking } from './rules/no-network-mocking.js';
import { noRestrictedTestApis } from './rules/no-restricted-test-apis.js';
import { requireTestTag } from './rules/require-test-tag.js';
export const rules = {
    'no-focused-tests': noFocusedTests,
    'no-internal-mocks': noInternalMocks,
    'no-network-mocking': noNetworkMocking,
    'no-restricted-test-apis': noRestrictedTestApis,
    'require-test-tag': requireTestTag,
};
const plugin = {
    meta: { name: '@test-strategy-guard/eslint-plugin', version: '0.1.0' },
    rules,
};
export default plugin;
/** Level patterns are project-relative; ESLint resolves `files` from its config directory. */
const anywhere = (pattern) => (pattern.startsWith('**/') ? pattern : `**/${pattern}`);
/**
 * Flat-config blocks generated from tsg.config: one block per test level,
 * with rules derived from the level's `ui`, `isolate`, `mocks`, `network` and `budget` settings.
 * Framework adapters supply the framework-specific API lists.
 */
export async function createConfig(options = {}) {
    const config = options.config ?? (await loadConfig(options));
    const severity = options.severity ?? 'error';
    const testing = config.frameworks.map((f) => f.testing ?? {});
    const uiImports = testing.flatMap((t) => t.uiImports ?? []);
    const uiMembers = testing.flatMap((t) => t.uiMembers ?? []);
    const isolationImports = testing.flatMap((t) => t.isolationImports ?? []);
    const configs = [{ name: 'tsg/plugin', plugins: { tsg: plugin } }];
    for (const [name, level] of Object.entries(config.levels)) {
        const levelRules = { 'tsg/no-focused-tests': severity };
        const imports = [];
        const members = [];
        const reasons = [];
        if (level.ui === 'forbid') {
            imports.push(...uiImports);
            members.push(...uiMembers);
            reasons.push('this level tests logic without rendering UI');
        }
        if (level.isolate) {
            imports.push(...isolationImports);
            reasons.push('keep the unit under test isolated from real infrastructure');
        }
        if (imports.length > 0 || members.length > 0) {
            levelRules['tsg/no-restricted-test-apis'] = [severity, { level: name, imports, members, reason: reasons.join('; ') }];
        }
        if (level.mocks === 'boundary-only')
            levelRules['tsg/no-internal-mocks'] = [severity, { level: name }];
        if (level.network === 'live')
            levelRules['tsg/no-network-mocking'] = [severity, { level: name }];
        if (level.budget?.requireTag)
            levelRules['tsg/require-test-tag'] = [severity, { tag: level.budget.requireTag }];
        configs.push({ name: `tsg/${name}`, files: toArray(level.match).map(anywhere), rules: levelRules });
    }
    return configs;
}
//# sourceMappingURL=index.js.map