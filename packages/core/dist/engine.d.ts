import { type ProjectAnalysis, type WorkspaceAnalysis } from './analyze.js';
import { type LoadConfigOptions } from './config.js';
import type { Diagnostic, ProjectContext, ResolvedConfig } from './types.js';
export type BaselineMode = 'use' | 'ignore' | 'update';
export interface CheckOptions extends LoadConfigOptions {
    /** Use an already resolved config instead of loading one. */
    config?: ResolvedConfig;
    /** `use` (default): hide violations recorded in the baseline. `update`: record all current violations. */
    baseline?: BaselineMode;
    /** Override today's date (YYYY-MM-DD) when checking exemption expiry. */
    today?: string;
}
export interface CheckResult {
    config: ResolvedConfig;
    analysis: WorkspaceAnalysis;
    diagnostics: Diagnostic[];
    suppressed: {
        exempted: number;
        baselined: number;
    };
    baselineWritten?: string;
}
export declare function createProjectContext(config: ResolvedConfig, analysis: ProjectAnalysis): ProjectContext;
export declare function runCheck(options?: CheckOptions): Promise<CheckResult>;
export declare function fingerprint(config: ResolvedConfig, d: Diagnostic): string;
export declare function readBaseline(file: string): Promise<Set<string>>;
export declare function writeBaseline(config: ResolvedConfig, diagnostics: Diagnostic[]): Promise<void>;
//# sourceMappingURL=engine.d.ts.map