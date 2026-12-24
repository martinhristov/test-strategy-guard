import fs from 'node:fs/promises';
import path from 'node:path';
import libCoverage from 'istanbul-lib-coverage';
import { glob } from 'tinyglobby';
import { ConfigError } from './config.js';
const METRICS = ['lines', 'statements', 'functions', 'branches'];
/** Merge Istanbul coverage from every listed test run and check the combined thresholds once. */
export async function checkCoverage(config, options = {}) {
    const patterns = options.input?.length ? options.input : config.coverage.input;
    const files = (await glob(patterns, { cwd: config.rootDir, absolute: true, ignore: ['**/node_modules/**'] })).sort();
    if (files.length === 0) {
        throw new ConfigError(`No coverage files match ${patterns.join(', ')} in ${config.rootDir}.`);
    }
    const map = libCoverage.createCoverageMap({});
    for (const file of files) {
        map.merge(JSON.parse(await fs.readFile(file, 'utf8')));
    }
    if (options.output) {
        const out = path.resolve(config.rootDir, options.output);
        await fs.mkdir(path.dirname(out), { recursive: true });
        await fs.writeFile(out, JSON.stringify(map.toJSON()));
    }
    const summary = map.getCoverageSummary();
    const totals = Object.fromEntries(METRICS.map((metric) => {
        const m = summary[metric];
        return [metric, { pct: Number(m.pct) || 0, covered: m.covered, total: m.total }];
    }));
    const failures = [];
    for (const [metric, min] of Object.entries(config.coverage.thresholds)) {
        if (totals[metric].pct < min)
            failures.push(`${metric} ${totals[metric].pct}% is below the ${min}% threshold`);
    }
    return { files, totals, failures };
}
//# sourceMappingURL=coverage.js.map