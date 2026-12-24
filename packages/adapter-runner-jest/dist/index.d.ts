import { type LoadConfigOptions, type ResolvedConfig, type RunnerAdapter } from '@test-strategy-guard/core';
export declare function jest(): RunnerAdapter;
export default jest;
export interface JestProjectsOptions extends LoadConfigOptions {
    config?: ResolvedConfig;
    /** Environment used for `env: 'dom'` levels. Default: `jsdom`. */
    domEnvironment?: string;
    /** Options merged into every project (preset, transform, moduleNameMapper, …). */
    base?: Record<string, unknown>;
    /** Extra options per level name. */
    perLevel?: Record<string, Record<string, unknown>>;
}
/** Jest `projects` generated from the Test Strategy Guard levels that use the `jest` runner. */
export declare function jestProjects(options?: JestProjectsOptions): Promise<Record<string, unknown>[]>;
//# sourceMappingURL=index.d.ts.map