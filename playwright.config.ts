import { defineConfig, devices } from '@playwright/test';
import { E2E_PORTS } from './e2e/support/test-data';

/**
 * Playwright E2E configuration for CampusHub.
 *
 * `npx playwright test` boots both servers automatically:
 *   - API:   the real Express app on an in-memory MongoDB (e2e/support/start-e2e-api.ts), port 3100
 *   - Web:   the React/Vite dev server on port 5174, proxying /api to the E2E API
 * Ports differ from the normal dev setup (3000/5173), so E2E runs never touch your dev database.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  testIgnore: '**/live/**', // live checks run against the deployed app: playwright.live.config.ts

  // All tests share one in-memory database and reset it before each test, so run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: { timeout: 10_000 },

  use: {
    baseURL: `http://localhost:${E2E_PORTS.client}`,
    // Fixed locale and timezone so dates and "10:00 AM" render the same on every machine.
    locale: 'en-US',
    timezoneId: 'UTC',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],

  webServer: [
    {
      name: 'API',
      command: 'npx tsx e2e/support/start-e2e-api.ts',
      url: `http://localhost:${E2E_PORTS.api}/api/v1/resources`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000, // the first run downloads the MongoDB binary
      stdout: 'pipe',
    },
    {
      name: 'Web',
      command: `npm --prefix client run dev -- --port ${E2E_PORTS.client} --strictPort`,
      url: `http://localhost:${E2E_PORTS.client}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { CAMPUSHUB_API_TARGET: `http://localhost:${E2E_PORTS.api}` },
    },
  ],
});
