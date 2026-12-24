#!/usr/bin/env node
import { ConfigError } from '@test-strategy-guard/core';
import { main } from './main.js';

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    if (error instanceof ConfigError || (error as Error)?.name === 'ConfigError') {
      process.stderr.write(`tsg: ${(error as Error).message}\n`);
    } else if ((error as { code?: string })?.code?.startsWith('ERR_PARSE_ARGS')) {
      process.stderr.write(`tsg: ${(error as Error).message}\nRun "tsg --help" for usage.\n`);
    } else {
      process.stderr.write(`${(error as Error)?.stack ?? String(error)}\n`);
    }
    process.exitCode = 2;
  },
);
