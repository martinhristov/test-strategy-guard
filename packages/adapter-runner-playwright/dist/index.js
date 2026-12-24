import path from 'node:path';
import { extractTestCases, loadConfig, toArray, unique, } from '@test-strategy-guard/core';
export function playwright() {
    return {
        name: 'playwright',
        // `test.describe` is recognised automatically; Playwright has no global `describe`.
        listTests: ({ file, source }) => extractTestCases(file, source, { testFunctions: ['test'], describeFunctions: [] }),
    };
}
export default playwright;
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `testDir`, `testMatch` and `grep` for playwright.config, generated from the Test Strategy Guard levels. */
export async function playwrightTests(options = {}) {
    const config = options.config ?? (await loadConfig(options));
    const levels = Object.entries(config.levels).filter(([name, level]) => options.level ? name === options.level : level.runner === 'playwright');
    const testMatch = levels.flatMap(([, level]) => toArray(level.match)).map((p) => (p.startsWith('**/') ? p : `**/${p}`));
    const tags = unique(levels.map(([, level]) => level.budget?.requireTag).filter((t) => Boolean(t)));
    return {
        testDir: path.resolve(options.cwd ?? process.cwd()),
        testMatch,
        grep: tags.length > 0 ? new RegExp(tags.map(escapeRegExp).join('|')) : undefined,
    };
}
//# sourceMappingURL=index.js.map