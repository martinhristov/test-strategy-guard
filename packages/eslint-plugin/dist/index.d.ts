import type { ESLint, Linter, Rule } from 'eslint';
import { type LoadConfigOptions, type ResolvedConfig } from '@test-strategy-guard/core';
export declare const rules: Record<string, Rule.RuleModule>;
declare const plugin: ESLint.Plugin;
export default plugin;
export interface CreateConfigOptions extends LoadConfigOptions {
    config?: ResolvedConfig;
    severity?: 'warn' | 'error';
}
/**
 * Flat-config blocks generated from tsg.config: one block per test level,
 * with rules derived from the level's `ui`, `isolate`, `mocks`, `network` and `budget` settings.
 * Framework adapters supply the framework-specific API lists.
 */
export declare function createConfig(options?: CreateConfigOptions): Promise<Linter.Config[]>;
//# sourceMappingURL=index.d.ts.map