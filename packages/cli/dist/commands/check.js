import { parseArgs } from 'node:util';
import { relPosix, runCheck } from '@test-strategy-guard/core';
import { format, REPORTERS } from '../reporters.js';
export async function check(argv) {
    const { values } = parseArgs({
        args: argv,
        options: {
            cwd: { type: 'string' },
            config: { type: 'string' },
            reporter: { type: 'string', default: 'pretty' },
            'update-baseline': { type: 'boolean', default: false },
            'no-baseline': { type: 'boolean', default: false },
            'max-warnings': { type: 'string' },
        },
    });
    const reporter = values.reporter;
    if (!REPORTERS.includes(reporter)) {
        process.stderr.write(`tsg: unknown reporter "${values.reporter}". Use one of: ${REPORTERS.join(', ')}.\n`);
        return 2;
    }
    const maxWarnings = values['max-warnings'] === undefined ? Number.POSITIVE_INFINITY : Number(values['max-warnings']);
    if (Number.isNaN(maxWarnings)) {
        process.stderr.write('tsg: --max-warnings must be a number.\n');
        return 2;
    }
    const result = await runCheck({
        cwd: values.cwd,
        configFile: values.config,
        baseline: values['update-baseline'] ? 'update' : values['no-baseline'] ? 'ignore' : 'use',
    });
    if (result.baselineWritten) {
        process.stdout.write(`Recorded ${result.suppressed.baselined} violation(s) in ${relPosix(process.cwd(), result.baselineWritten)}. Commit it; later runs report only new violations.\n`);
        return 0;
    }
    process.stdout.write(format(result, reporter));
    const errors = result.diagnostics.filter((d) => d.severity === 'error').length;
    const warnings = result.diagnostics.length - errors;
    return errors > 0 || warnings > maxWarnings ? 1 : 0;
}
//# sourceMappingURL=check.js.map