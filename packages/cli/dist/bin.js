#!/usr/bin/env node
import { ConfigError } from '@test-strategy-guard/core';
import { main } from './main.js';
main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
}, (error) => {
    if (error instanceof ConfigError || error?.name === 'ConfigError') {
        process.stderr.write(`tsg: ${error.message}\n`);
    }
    else if (error?.code?.startsWith('ERR_PARSE_ARGS')) {
        process.stderr.write(`tsg: ${error.message}\nRun "tsg --help" for usage.\n`);
    }
    else {
        process.stderr.write(`${error?.stack ?? String(error)}\n`);
    }
    process.exitCode = 2;
});
//# sourceMappingURL=bin.js.map