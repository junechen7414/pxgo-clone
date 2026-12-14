import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  tsconfig: './tsconfig.e2e.json',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  maxFailures: 1,
  forbidOnly: Boolean(process.env['CI']),
  timeout: 60_000,
  globalTimeout: 10 * 60_000,
  expect: { timeout: 10_000 },
  outputDir: './test-results/e2e/artifacts',
  reporter: [
    ['list'],
    ['junit', { outputFile: './test-results/e2e/junit.xml' }],
  ],
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
