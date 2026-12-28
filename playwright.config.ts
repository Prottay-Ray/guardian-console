import { defineConfig, devices } from '@playwright/test';

/*
 * These tests run against a real guardian-server. They create their own services, flows and users
 * and never look at anything else, but they do leave them behind. Use a server made for testing.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const isCi = Boolean(process.env.CI);

export const ADMIN_STATE = 'test-results/.auth/admin.json';

const chromium = {
  ...devices['Desktop Chrome'],
  // Set to "chrome" to use the installed browser instead of the one from Playwright.
  channel: process.env.E2E_CHANNEL,
  // Chrome lets a page copy after a click. The Chromium of Playwright refuses that unless it is told.
  permissions: ['clipboard-write'],
};
// Playwright gives it the screen of a Mac, with four times the pixels. Without graphics hardware, as on GitHub, painting
// them took so long that tests ran out of time.
const safari = { ...devices['Desktop Safari'], deviceScaleFactor: 1 };
const ours = { viewport: { width: 1440, height: 900 }, storageState: ADMIN_STATE };
// CI minutes are limited, so there the other browsers only do what could differ between them.
const others = isCi ? { grep: /@every-browser/ } : {};
const signedIn = { testMatch: /\.spec\.ts/, dependencies: ['sign-in'] };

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
    actionTimeout: 7000,
    trace: 'retain-on-failure',
  },
  webServer: {
    // CI tests what users get. React is many times slower during development, and its computers are slow.
    command: isCi ? 'pnpm preview:e2e' : 'pnpm dev',
    url: baseURL,
    timeout: 120_000,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'sign-in', testMatch: /sign-in\.setup\.ts/, use: chromium },
    { name: 'chromium', ...signedIn, use: { ...chromium, ...ours } },
    { name: 'firefox', ...signedIn, ...others, use: { ...devices['Desktop Firefox'], ...ours } },
    // The engine of Safari, but not Safari itself.
    { name: 'webkit', ...signedIn, ...others, use: { ...safari, ...ours } },
  ],
});
