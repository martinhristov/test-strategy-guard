import { type CheckResult } from '@test-strategy-guard/core';
export type ReporterName = 'pretty' | 'json' | 'github';
export declare const REPORTERS: ReporterName[];
export declare function format(result: CheckResult, reporter: ReporterName): string;
export declare function formatPretty(result: CheckResult): string;
export declare function formatJson(result: CheckResult): string;
/** GitHub Actions workflow commands: inline annotations on the pull request. */
export declare function formatGithub(result: CheckResult): string;
//# sourceMappingURL=reporters.d.ts.map