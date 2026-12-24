import path from 'node:path';
import { suggestSpecName } from './specs.js';
import { toArray } from './util.js';
export function defineRule(rule) {
    return rule;
}
const KIND_LABELS = {
    ui: 'UI component',
    logic: 'Service',
    util: 'Utility',
};
export function kindLabel(kind) {
    return KIND_LABELS[kind] ?? `Artifact (${kind})`;
}
export function requirementApplies(req, ctx) {
    return req.when ? req.when(ctx) : true;
}
export const testFileLevelRule = defineRule({
    id: 'test-file-level',
    meta: { description: 'Every test file must match exactly one test level.', defaultSeverity: 'error' },
    check(ctx) {
        const known = Object.entries(ctx.config.levels)
            .map(([name, level]) => `${name} (${toArray(level.match).join(', ')})`)
            .join('; ');
        for (const tf of ctx.testFiles) {
            if (tf.levels.length === 0) {
                ctx.report({
                    file: tf.file,
                    message: 'Test file does not match any test level.',
                    hint: `Rename it to match one of: ${known}.`,
                });
            }
            else if (tf.levels.length > 1) {
                ctx.report({
                    file: tf.file,
                    message: `Test file matches several test levels: ${tf.levels.join(', ')}.`,
                    hint: 'Make the level patterns in your config mutually exclusive.',
                });
            }
        }
    },
});
export const artifactSpecRule = defineRule({
    id: 'artifact-spec',
    meta: { description: 'Each artifact must have a test at the level its kind requires.', defaultSeverity: 'error' },
    check(ctx) {
        for (const req of ctx.config.requirements) {
            if (!req.artifacts?.length || !requirementApplies(req, ctx))
                continue;
            const level = ctx.config.levels[req.level];
            for (const artifact of ctx.artifactsOf(...req.artifacts)) {
                if (ctx.findSpecs(artifact, req.level).length > 0)
                    continue;
                const suggestion = suggestSpecName(artifact.file, level);
                const subject = artifact.name ? `"${artifact.name}" ` : '';
                ctx.report({
                    file: artifact.file,
                    line: artifact.line,
                    message: `${kindLabel(artifact.kind)} ${subject}has no ${req.level} test.`,
                    hint: suggestion
                        ? `Add ${path.basename(suggestion)} next to it. Classified because ${artifact.reason}.`
                        : `Classified because ${artifact.reason}.`,
                });
            }
        }
    },
});
export const requiredLevelRule = defineRule({
    id: 'required-level',
    meta: { description: 'Projects must contain the test levels their type requires.', defaultSeverity: 'error' },
    check(ctx) {
        for (const req of ctx.config.requirements) {
            if (req.artifacts?.length || !requirementApplies(req, ctx))
                continue;
            if (ctx.testFilesOf(req.level).length > 0)
                continue;
            const patterns = toArray(ctx.config.levels[req.level].match).join(', ');
            ctx.report({
                message: `Project "${ctx.project.name}" (${ctx.project.type}) has no ${req.level} tests.`,
                hint: `${req.description ? `${req.description}. ` : ''}Add files matching ${patterns}.`,
            });
        }
    },
});
export const forbiddenLevelRule = defineRule({
    id: 'forbidden-level',
    meta: { description: 'Test levels that do not apply to a project must not be used.', defaultSeverity: 'error' },
    check(ctx) {
        for (const req of ctx.config.requirements) {
            if (!req.forbidOtherwise || !req.when || req.when(ctx))
                continue;
            for (const tf of ctx.testFilesOf(req.level)) {
                ctx.report({
                    file: tf.file,
                    message: `${req.level} tests are not allowed in a ${ctx.project.type} project.`,
                    hint: req.description,
                });
            }
        }
    },
});
export const levelBudgetRule = defineRule({
    id: 'level-budget',
    meta: { description: 'Levels with a budget stay within it, and every test carries the required tag.', defaultSeverity: 'error' },
    async check(ctx) {
        for (const [name, level] of Object.entries(ctx.config.levels)) {
            const budget = level.budget;
            if (!budget)
                continue;
            const files = ctx.testFilesOf(name);
            if (files.length === 0)
                continue;
            if (!ctx.runnerFor(name)?.listTests) {
                ctx.report({
                    message: `Cannot check the ${name} budget: no runner adapter "${level.runner ?? '(none)'}" that can list tests is configured.`,
                    hint: 'Add the runner adapter to "runners" in your config.',
                });
                continue;
            }
            let total = 0;
            for (const file of files) {
                const tests = await ctx.listTests(file);
                total += tests.length;
                if (!budget.requireTag)
                    continue;
                for (const test of tests) {
                    if (test.tags.includes(budget.requireTag))
                        continue;
                    ctx.report({
                        file: file.file,
                        line: test.line,
                        message: `${name} test "${test.title}" is missing the ${budget.requireTag} tag.`,
                        hint: `Only critical flows belong in ${name}. Tag the test, or cover it at a lower level.`,
                    });
                }
            }
            if (budget.maxTests !== undefined && total > budget.maxTests) {
                ctx.report({
                    message: `${name} has ${total} tests, over the budget of ${budget.maxTests}.`,
                    hint: `Keep ${name} to critical flows; move detailed cases to integration or component tests.`,
                });
            }
        }
    },
});
export const builtinRules = [
    testFileLevelRule,
    artifactSpecRule,
    requiredLevelRule,
    forbiddenLevelRule,
    levelBudgetRule,
];
//# sourceMappingURL=rules.js.map