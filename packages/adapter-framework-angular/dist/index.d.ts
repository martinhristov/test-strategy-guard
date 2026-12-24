import { type Classification, type FrameworkAdapter, type WorkspaceAdapter } from '@test-strategy-guard/core';
export declare const DEFAULT_ANGULAR_IGNORE: string[];
export interface AngularAdapterOptions {
    /** Project-relative globs never classified. Replaces the defaults. */
    ignore?: string[];
}
export declare function angular(options?: AngularAdapterOptions): FrameworkAdapter;
export default angular;
/**
 * - `@Component` / `@Directive` classes → `ui`
 * - `@Injectable` / `@Pipe` classes, functional guards/interceptors/resolvers, signal stores → `logic`
 * - other exported functions, in files without decorated classes → `util`
 */
export declare function classifyAngular(file: string, source: string): Classification[];
/** Projects from angular.json (Angular CLI multi-project workspaces). */
export declare function angularCliWorkspace(): WorkspaceAdapter;
//# sourceMappingURL=index.d.ts.map