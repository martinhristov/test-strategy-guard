import path from 'node:path';
import { parseArgs } from 'node:util';
import { analyzeWorkspace, createMatcher, createProjectContext, isInside, kindLabel, loadConfig, relPosix, requirementApplies, suggestSpecName, } from '@test-strategy-guard/core';
import pc from 'picocolors';
export async function explain(argv) {
    const { values, positionals } = parseArgs({
        args: argv,
        allowPositionals: true,
        options: { cwd: { type: 'string' }, config: { type: 'string' } },
    });
    const target = positionals[0];
    if (!target) {
        process.stderr.write('Usage: tsg explain <file>\n');
        return 2;
    }
    const cwd = path.resolve(values.cwd ?? process.cwd());
    const file = path.resolve(cwd, target);
    const config = await loadConfig({ cwd, configFile: values.config });
    const analysis = await analyzeWorkspace(config);
    const owner = analysis.projects
        .filter((p) => isInside(file, p.project.root))
        .sort((a, b) => b.project.root.length - a.project.root.length)[0];
    const out = [pc.bold(relPosix(config.rootDir, file))];
    if (!owner) {
        out.push(`  Not inside any project found by the "${analysis.workspace}" workspace adapter.`);
        process.stdout.write(`${out.join('\n')}\n`);
        return 1;
    }
    const { project } = owner;
    const ctx = createProjectContext(config, owner);
    const rel = relPosix(project.root, file);
    out.push(`  Project     ${project.name} (${project.type})${project.tags.length ? ` tags: ${project.tags.join(', ')}` : ''}`);
    out.push(`  Frameworks  ${owner.frameworks.map((f) => f.name).join(', ') || '(none configured)'}`);
    const testFile = owner.testFiles.find((t) => t.file === file);
    if (testFile) {
        if (testFile.level) {
            out.push(`  Test file   level ${pc.cyan(testFile.level)}`);
            const level = config.levels[testFile.level];
            const policy = [
                level.env && `env ${level.env}`,
                level.network && `network ${level.network}`,
                level.ui && `ui ${level.ui}`,
                level.mocks && `mocks ${level.mocks}`,
                level.isolate && 'isolated',
            ].filter(Boolean);
            if (policy.length)
                out.push(`  Policy      ${policy.join(', ')}`);
            const tests = await ctx.listTests(testFile);
            for (const t of tests)
                out.push(`    • ${t.title}${t.tags.length ? pc.dim(`  ${t.tags.join(' ')}`) : ''}`);
        }
        else {
            out.push(`  Test file   ${pc.red(testFile.levels.length ? `matches several levels: ${testFile.levels.join(', ')}` : 'matches no test level')}`);
        }
    }
    const artifacts = owner.artifacts.filter((a) => a.file === file);
    if (!testFile && artifacts.length === 0) {
        const inSources = createMatcher(config.sources.include)(rel);
        const excludedBy = config.sources.exclude.find((g) => createMatcher(g)(rel));
        const override = Object.entries(config.classify).find(([g]) => createMatcher(g)(rel));
        const ignoredBy = owner.frameworks.find((f) => createMatcher(f.ignore)(rel));
        const why = override
            ? `classify override "${override[0]}" → ${override[1]}`
            : !inSources
                ? `outside sources.include (${config.sources.include.join(', ')})`
                : excludedBy
                    ? `excluded by "${excludedBy}"`
                    : ignoredBy
                        ? `ignored by the ${ignoredBy.name} adapter`
                        : 'no framework adapter recognised a component, service or utility in it';
        out.push(`  Not classified: ${why}.`);
    }
    for (const artifact of artifacts) {
        out.push(`  ${pc.cyan(artifact.kind.padEnd(10))}  ${kindLabel(artifact.kind)} ${artifact.name ?? ''}`);
        out.push(`              ${pc.dim(`because ${artifact.reason}`)}`);
        for (const req of config.requirements) {
            if (!req.artifacts?.includes(artifact.kind))
                continue;
            if (!requirementApplies(req, ctx)) {
                out.push(`              ${req.level}: not required in this project`);
                continue;
            }
            const specs = ctx.findSpecs(artifact, req.level);
            if (specs.length) {
                out.push(`              ${req.level}: ${pc.green('✔')} ${specs.map((s) => relPosix(config.rootDir, s.file)).join(', ')}`);
            }
            else {
                const suggestion = suggestSpecName(file, config.levels[req.level]);
                out.push(`              ${req.level}: ${pc.red('✖ missing')}${suggestion ? ` (expected ${path.basename(suggestion)})` : ''}`);
            }
        }
    }
    process.stdout.write(`${out.join('\n')}\n`);
    return 0;
}
//# sourceMappingURL=explain.js.map