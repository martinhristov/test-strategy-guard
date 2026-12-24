import { type LoadConfigOptions, type ResolvedConfig, type RunnerAdapter } from '@test-strategy-guard/core';
export declare function vitest(): RunnerAdapter;
export default vitest;
export interface VitestProjectsOptions extends LoadConfigOptions {
    config?: ResolvedConfig;
    /** Environment used for `env: 'dom'` levels. Default: `jsdom`. */
    domEnvironment?: string;
    /** Extra setup files: one list for every level, or a list per level name. They run after the network guard. */
    setupFiles?: string[] | Record<string, string[]>;
    /** Extra Vitest `test` options per level name. */
    test?: Record<string, Record<string, unknown>>;
}
export interface VitestProject {
    extends: true;
    test: {
        name: string;
        include: string[];
        environment: string;
        setupFiles: string[];
        [option: string]: unknown;
    };
}
/**
 * Vitest `test.projects` entries generated from the Test Strategy Guard levels that use the
 * `vitest` runner. One source of truth: the level patterns, environments and
 * network policies in tsg.config are what Vitest runs. Requires Vitest ≥ 3.2.
 */
export declare function vitestProjects(options?: VitestProjectsOptions): Promise<VitestProject[]>;
//# sourceMappingURL=index.d.ts.map