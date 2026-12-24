import { type Classification, type FrameworkAdapter } from '@test-strategy-guard/core';
export declare const DEFAULT_REACT_IGNORE: string[];
export interface ReactAdapterOptions {
    /** Project-relative globs never classified. Replaces the defaults. */
    ignore?: string[];
}
export declare function react(options?: ReactAdapterOptions): FrameworkAdapter;
export default react;
/**
 * - exported functions/classes rendering JSX, and memo/forwardRef/lazy wrappers → `ui`
 * - exported `use*` hooks → `logic`
 * - other exported functions, in files without components → `util`
 */
export declare function classifyReact(file: string, source: string): Classification[];
//# sourceMappingURL=index.d.ts.map