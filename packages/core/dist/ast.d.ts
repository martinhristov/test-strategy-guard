import ts from 'typescript';
import type { TestCase } from './types.js';
export declare function scriptKindFor(file: string): ts.ScriptKind;
export declare function parseSource(file: string, source: string): ts.SourceFile;
export declare function lineOf(sf: ts.SourceFile, node: ts.Node): number;
export declare function isExported(node: ts.Node): boolean;
export declare function isDefaultExport(node: ts.Node): boolean;
export interface ExtractTestCasesOptions {
    /** Functions that declare a test. Default: `it`, `test`. */
    testFunctions?: string[];
    /** Functions that declare a group. Default: `describe`. `test.describe` is always recognised. */
    describeFunctions?: string[];
}
/** Tags like `@critical` in a title. */
export declare function tagsInTitle(title: string): string[];
/**
 * Statically lists test cases and their tags (from titles, `{ tag }` options
 * and enclosing describe blocks). Works for Jest, Vitest, Mocha and Playwright style APIs.
 */
export declare function extractTestCases(file: string, source: string, options?: ExtractTestCasesOptions): TestCase[];
//# sourceMappingURL=ast.d.ts.map