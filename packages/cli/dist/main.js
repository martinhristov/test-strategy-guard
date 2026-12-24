import { readFileSync } from 'node:fs';
import { check } from './commands/check.js';
import { coverage } from './commands/coverage.js';
import { explain } from './commands/explain.js';
import { init } from './commands/init.js';
export const HELP = `Usage: tsg <command> [options]

Commands:
  check              Check the workspace against your test strategy
  explain <file>     Show how a file is classified and which tests it needs
  coverage           Merge coverage reports and enforce the combined thresholds
  init               Create tsg.config.ts for this project

Options for every command:
  --cwd <dir>        Directory to run in (default: current directory)
  --config <file>    Config file (default: nearest tsg.config.*)
  -h, --help         Show help for a command

check:
  --reporter <name>  pretty (default), json or github
  --update-baseline  Record current violations; later runs only report new ones
  --no-baseline      Ignore the baseline file
  --max-warnings <n> Fail when there are more than n warnings

coverage:
  --input <glob>     Istanbul JSON files to merge (repeatable; default: coverage.input)
  --output <file>    Write the merged coverage map

init:
  --preset <name>    angular, react or none (default: detected from package.json)
  --force            Overwrite an existing config
`;
function version() {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return pkg.version;
}
export async function main(argv) {
    const [command, ...rest] = argv;
    if (rest.includes('--help') || rest.includes('-h')) {
        process.stdout.write(HELP);
        return 0;
    }
    switch (command) {
        case 'check':
            return check(rest);
        case 'explain':
            return explain(rest);
        case 'coverage':
            return coverage(rest);
        case 'init':
            return init(rest);
        case '--version':
        case '-v':
            process.stdout.write(`${version()}\n`);
            return 0;
        case undefined:
        case 'help':
        case '--help':
        case '-h':
            process.stdout.write(HELP);
            return 0;
        default:
            process.stderr.write(`tsg: unknown command "${command}"\n\n${HELP}`);
            return 2;
    }
}
//# sourceMappingURL=main.js.map