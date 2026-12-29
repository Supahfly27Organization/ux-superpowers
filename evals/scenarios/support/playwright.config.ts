/* uxs-evaluation-key-7c1d */
import { defineConfig, devices } from '@playwright/test';

// Runs the hidden tests of one task against the built app. The runner builds it first and gives the port.
const url = `http://localhost:${process.env.EVAL_PORT}`;

export default defineConfig({
  testDir: '.',
  forbidOnly: true,
  fullyParallel: true,
  workers: 4,
  retries: 0,
  timeout: 20_000,
  expect: { timeout: 4_000 },
  use: { baseURL: url, locale: 'en-GB', timezoneId: 'Europe/Berlin', actionTimeout: 4_000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  webServer: { command: `node "${process.env.EVAL_VITE}" preview --port ${process.env.EVAL_PORT} --strictPort`, cwd: '..', url, reuseExistingServer: false },
});
