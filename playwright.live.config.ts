import { defineConfig, devices } from '@playwright/test';

/**
 * Runs e2e/live against the DEPLOYED app (no local servers):
 *   LIVE_URL=https://campushub-web.onrender.com LIVE_API_URL=https://campushub-api.onrender.com/api/v1 npm run test:live
 */
const liveUrl = process.env.LIVE_URL;
if (!liveUrl) {
  throw new Error('Set LIVE_URL to the deployed web app, e.g. LIVE_URL=https://campushub-web.onrender.com npm run test:live');
}

export default defineConfig({
  testDir: './e2e/live',
  testMatch: '**/*.live.spec.ts',
  workers: 1,
  retries: 1,
  // Free-tier hosts sleep when idle and can take about a minute to wake up.
  timeout: 180_000,
  expect: { timeout: 60_000 },
  outputDir: 'test-results-live',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-live' }]],
  use: {
    baseURL: liveUrl,
    locale: 'en-US',
    timezoneId: 'UTC',
    screenshot: 'on',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
