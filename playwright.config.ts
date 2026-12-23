import { defineConfig, devices } from '@playwright/test';

/*
 * These tests run against a real guardian-server. They create their own services, flows and users
 * and never look at anything else, but they do leave them behind. Use a server made for testing.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const isCi = Boolean(process.env.CI);

export const ADMIN_STATE = 'test-results/.auth/admin.json';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/runs',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  workers: 2,
  timeout: 30_000,
  expect: { timeout: 7000 },
  reporter: isCi ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    // Set to "chrome" to use the installed browser instead of the one from Playwright.
    channel: process.env.E2E_CHANNEL,
    actionTimeout: 7000,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm dev',
    url: baseURL,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'sign-in', testMatch: /sign-in\.setup\.ts/ },
    {
      name: 'console',
      testMatch: /\.spec\.ts/,
      dependencies: ['sign-in'],
      use: { storageState: ADMIN_STATE },
    },
  ],
});
