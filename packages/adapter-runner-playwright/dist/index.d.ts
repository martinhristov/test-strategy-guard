import { type LoadConfigOptions, type ResolvedConfig, type RunnerAdapter } from '@test-strategy-guard/core';
export declare function playwright(): RunnerAdapter;
export default playwright;
export interface PlaywrightTestsOptions extends LoadConfigOptions {
    config?: ResolvedConfig;
    /** Only this level. Default: every level whose runner is `playwright`. */
    level?: string;
}
export interface PlaywrightTestSelection {
    testDir: string;
    testMatch: string[];
    grep?: RegExp;
}
/** `testDir`, `testMatch` and `grep` for playwright.config, generated from the Test Strategy Guard levels. */
export declare function playwrightTests(options?: PlaywrightTestsOptions): Promise<PlaywrightTestSelection>;
//# sourceMappingURL=index.d.ts.map