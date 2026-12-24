import type { CoverageMetric, ResolvedConfig } from './types.js';
export interface CoverageTotals {
    pct: number;
    covered: number;
    total: number;
}
export interface CoverageResult {
    files: string[];
    totals: Record<CoverageMetric, CoverageTotals>;
    failures: string[];
}
export interface CheckCoverageOptions {
    /** Globs of Istanbul JSON files, relative to the workspace root. Defaults to `coverage.input`. */
    input?: string[];
    /** Write the merged coverage map here (Istanbul JSON). */
    output?: string;
}
/** Merge Istanbul coverage from every listed test run and check the combined thresholds once. */
export declare function checkCoverage(config: ResolvedConfig, options?: CheckCoverageOptions): Promise<CoverageResult>;
//# sourceMappingURL=coverage.d.ts.map