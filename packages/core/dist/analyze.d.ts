import type { Artifact, FrameworkAdapter, Project, ResolvedConfig, TestFile } from './types.js';
export interface ProjectAnalysis {
    project: Project;
    frameworks: FrameworkAdapter[];
    artifacts: Artifact[];
    testFiles: TestFile[];
}
export interface WorkspaceAnalysis {
    workspace: string;
    projects: ProjectAnalysis[];
}
export declare function analyzeWorkspace(config: ResolvedConfig): Promise<WorkspaceAnalysis>;
export declare function levelPatterns(config: ResolvedConfig): string[];
//# sourceMappingURL=analyze.d.ts.map