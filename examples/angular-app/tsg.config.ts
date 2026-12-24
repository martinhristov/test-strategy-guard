import { defineConfig } from 'test-strategy-guard';
import angular from '@test-strategy-guard/preset-angular';

export default defineConfig({
  extends: [angular],
  coverage: {
    input: ['coverage/coverage-final.json'],
    thresholds: { lines: 80, branches: 75, functions: 80, statements: 80 },
  },
});
