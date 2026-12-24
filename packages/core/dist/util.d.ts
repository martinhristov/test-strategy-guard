export declare function toArray<T>(value: T | readonly T[] | undefined): T[];
export declare function unique<T>(items: Iterable<T>): T[];
export declare function toPosix(p: string): string;
/** Relative path with forward slashes. */
export declare function relPosix(from: string, to: string): string;
/** True when `child` is `parent` or inside it. */
export declare function isInside(child: string, parent: string): boolean;
export declare function readJson<T>(file: string): Promise<T | undefined>;
export declare function fileExists(file: string): Promise<boolean>;
export type Matcher = (relPath: string) => boolean;
export declare function createMatcher(globs: string | readonly string[] | undefined): Matcher;
//# sourceMappingURL=util.d.ts.map