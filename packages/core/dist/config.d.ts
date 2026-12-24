import type { ResolvedConfig, TestStrategyGuardConfig, TestStrategyGuardPreset } from './types.js';
export declare class ConfigError extends Error {
    name: string;
}
export declare const CONFIG_FILES: string[];
export declare const DEFAULT_IGNORES: string[];
export declare const DEFAULT_SOURCES: string[];
export declare const DEFAULT_SOURCE_EXCLUDES: string[];
export declare const DEFAULT_TESTS: string[];
export declare function defineConfig(config: TestStrategyGuardConfig): TestStrategyGuardConfig;
export declare function definePreset(preset: TestStrategyGuardPreset): TestStrategyGuardPreset;
export declare function findConfigFile(cwd: string): Promise<string | undefined>;
export interface LoadConfigOptions {
    cwd?: string;
    configFile?: string;
}
export declare function loadConfig(options?: LoadConfigOptions): Promise<ResolvedConfig>;
/** Merge two configs; `override` wins. Lists of adapters, rules and requirements are keyed by name/id/level. */
export declare function mergeConfigs(base: TestStrategyGuardConfig, override: TestStrategyGuardConfig): TestStrategyGuardConfig;
/** Resolve `extends` depth-first: parents in order, then the config itself. */
export declare function flattenConfig(config: TestStrategyGuardConfig): TestStrategyGuardConfig;
export declare function resolveConfig(input: TestStrategyGuardConfig, location: {
    rootDir: string;
    configFile?: string;
}): ResolvedConfig;
//# sourceMappingURL=config.d.ts.map