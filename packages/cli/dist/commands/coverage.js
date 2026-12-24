import { parseArgs } from 'node:util';
import { checkCoverage, loadConfig } from '@test-strategy-guard/core';
import pc from 'picocolors';
export async function coverage(argv) {
    const { values } = parseArgs({
        args: argv,
        options: {
            cwd: { type: 'string' },
            config: { type: 'string' },
            input: { type: 'string', multiple: true },
            output: { type: 'string' },
        },
    });
    const config = await loadConfig({ cwd: values.cwd, configFile: values.config });
    const result = await checkCoverage(config, { input: values.input, output: values.output });
    const lines = [`Merged ${result.files.length} coverage report${result.files.length === 1 ? '' : 's'}:`];
    for (const [metric, totals] of Object.entries(result.totals)) {
        const min = config.coverage.thresholds[metric];
        const ok = min === undefined || totals.pct >= min;
        const threshold = min === undefined ? '' : pc.dim(` (min ${min}%)`);
        lines.push(`  ${metric.padEnd(11)} ${(ok ? pc.green : pc.red)(`${totals.pct}%`.padStart(7))}  ${totals.covered}/${totals.total}${threshold}`);
    }
    if (Object.keys(config.coverage.thresholds).length === 0) {
        lines.push(pc.dim('  No thresholds configured; set coverage.thresholds in tsg.config.'));
    }
    for (const failure of result.failures)
        lines.push(`${pc.red('✖')} ${failure}`);
    process.stdout.write(`${lines.join('\n')}\n`);
    return result.failures.length ? 1 : 0;
}
//# sourceMappingURL=coverage.js.map