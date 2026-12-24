import type { ProjectContext, Requirement, Rule } from './types.js';
export declare function defineRule(rule: Rule): Rule;
export declare function kindLabel(kind: string): string;
export declare function requirementApplies(req: Requirement, ctx: ProjectContext): boolean;
export declare const testFileLevelRule: Rule;
export declare const artifactSpecRule: Rule;
export declare const requiredLevelRule: Rule;
export declare const forbiddenLevelRule: Rule;
export declare const levelBudgetRule: Rule;
export declare const builtinRules: Rule[];
//# sourceMappingURL=rules.d.ts.map