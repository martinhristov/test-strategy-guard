import { defineConfig } from '@playwright/test';
import { playwrightTests } from '@test-strategy-guard/adapter-runner-playwright';

// E2E runs against a deployed environment with a live backend.
export default defineConfig({
  ...(await playwrightTests()),
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4200',
    trace: 'retain-on-failure',
  },
});
