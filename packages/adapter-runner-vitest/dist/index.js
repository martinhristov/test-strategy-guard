import { fileURLToPath } from 'node:url';
import { extractTestCases, loadConfig, toArray, } from '@test-strategy-guard/core';
export function vitest() {
    return {
        name: 'vitest',
        listTests: ({ file, source }) => extractTestCases(file, source, { testFunctions: ['it', 'test'], describeFunctions: ['describe', 'suite'] }),
    };
}
export default vitest;
function guardSetup(policy) {
    if (policy !== 'deny' && policy !== 'mock-only')
        return [];
    return [fileURLToPath(new URL(`./setup/${policy}.js`, import.meta.url))];
}
/**
 * Vitest `test.projects` entries generated from the Test Strategy Guard levels that use the
 * `vitest` runner. One source of truth: the level patterns, environments and
 * network policies in tsg.config are what Vitest runs. Requires Vitest ≥ 3.2.
 */
export async function vitestProjects(options = {}) {
    const config = options.config ?? (await loadConfig(options));
    return Object.entries(config.levels)
        .filter(([, level]) => level.runner === 'vitest')
        .map(([name, level]) => {
        const extra = Array.isArray(options.setupFiles) ? options.setupFiles : (options.setupFiles?.[name] ?? []);
        return {
            extends: true,
            test: {
                ...options.test?.[name],
                name,
                include: toArray(level.match),
                environment: level.env === 'dom' ? (options.domEnvironment ?? 'jsdom') : 'node',
                setupFiles: [...guardSetup(level.network), ...extra],
            },
        };
    });
}
//# sourceMappingURL=index.js.map