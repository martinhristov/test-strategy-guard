import type { Artifact, LevelConfig, TestFile } from './types.js';
/** File-name segments that mark a test file rather than naming its subject. */
export declare const DEFAULT_SUFFIX_TOKENS: string[];
/** `user.service.ts` → `user.service`. */
export declare function artifactStem(file: string): string;
/**
 * True when the spec's name is the stem plus test tokens only:
 * `user.service.unit.spec.ts` matches `user.service`, `user.spec.ts` does not match `user.service`.
 */
export declare function specMatchesStem(specFile: string, stem: string, tokens: ReadonlySet<string>): boolean;
/** Tests for an artifact: same directory or a sibling `__tests__` directory, same stem. */
export declare function findSpecsFor(artifact: Artifact, testFiles: readonly TestFile[], tokens: ReadonlySet<string>, level?: string): TestFile[];
/** Suggested spec path for an artifact, derived from the level's first pattern. */
export declare function suggestSpecName(artifactFile: string, level: LevelConfig): string | undefined;
//# sourceMappingURL=specs.d.ts.map