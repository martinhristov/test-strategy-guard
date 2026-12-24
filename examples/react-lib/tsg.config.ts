import { defineConfig } from 'test-strategy-guard';
import react from '@test-strategy-guard/preset-react';

// A library: integration tests are optional and e2e tests are not allowed (see the recommended preset).
export default defineConfig({
  extends: [react],
  coverage: { thresholds: { lines: 90, branches: 85 } },
});
