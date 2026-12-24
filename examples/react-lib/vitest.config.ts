import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => ({
  test: {
    projects: await vitestProjects(),
    coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], reporter: ['text', 'json'] },
  },
}));
