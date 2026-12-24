import type { ResolvedConfig, WorkspaceAdapter } from './types.js';
/** The directory itself is the only project. Always applies. */
export declare function singleProject(): WorkspaceAdapter;
/** npm, yarn and pnpm workspaces (`package.json#workspaces` or `pnpm-workspace.yaml`). */
export declare function nodeWorkspaces(): WorkspaceAdapter;
/** Minimal reader for the `packages:` list of pnpm-workspace.yaml. */
export declare function parsePnpmWorkspace(yaml: string): string[];
export declare function builtinWorkspaces(): WorkspaceAdapter[];
export declare function resolveWorkspaceAdapter(config: ResolvedConfig): Promise<WorkspaceAdapter>;
//# sourceMappingURL=workspace.d.ts.map