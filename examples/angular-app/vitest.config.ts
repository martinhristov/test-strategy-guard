import angular from '@analogjs/vite-plugin-angular';
import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';
import { defineConfig } from 'vitest/config';

// Unit, component and integration tests run in one Vitest process, so coverage is combined.
// Level patterns, environments and network guards come from tsg.config.ts.
export default defineConfig(async () => ({
  plugins: [angular()],
  test: {
    globals: true,
    projects: await vitestProjects({ setupFiles: ['src/test-setup.ts'] }),
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text', 'json'],
    },
  },
}));
