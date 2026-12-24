import { createRequire } from 'node:module';
import { extractTestCases, loadConfig, toArray, } from '@test-strategy-guard/core';
export function jest() {
    return {
        name: 'jest',
        listTests: ({ file, source }) => extractTestCases(file, source, {
            testFunctions: ['it', 'test', 'fit', 'xit', 'xtest'],
            describeFunctions: ['describe', 'fdescribe', 'xdescribe'],
        }),
    };
}
export default jest;
const require = createRequire(import.meta.url);
function guardSetup(policy) {
    if (policy !== 'deny' && policy !== 'mock-only')
        return [];
    return [require.resolve(`@test-strategy-guard/runtime/setup/${policy}`)];
}
/** Jest `projects` generated from the Test Strategy Guard levels that use the `jest` runner. */
export async function jestProjects(options = {}) {
    const config = options.config ?? (await loadConfig(options));
    return Object.entries(config.levels)
        .filter(([, level]) => level.runner === 'jest')
        .map(([name, level]) => {
        const base = { ...options.base, ...options.perLevel?.[name] };
        const extraSetup = Array.isArray(base.setupFilesAfterEnv) ? base.setupFilesAfterEnv : [];
        return {
            ...base,
            displayName: name,
            testMatch: toArray(level.match).map((p) => `<rootDir>/${p}`),
            testEnvironment: level.env === 'dom' ? (options.domEnvironment ?? 'jsdom') : 'node',
            setupFilesAfterEnv: [...guardSetup(level.network), ...extraSetup],
        };
    });
}
//# sourceMappingURL=index.js.map