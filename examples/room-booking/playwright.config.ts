import { defineConfig, devices } from '@playwright/test';

const app = 'http://localhost:4173';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: app,
    locale: 'en-GB',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 664 } } },
    // The stand-in does not depend on the width.
    { name: 'laptop', testIgnore: 'stand-in.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: app, reuseExistingServer: false },
    { command: 'npx vite --port 5179 --strictPort', url: 'http://localhost:5179', reuseExistingServer: false, env: { API_URL: '' } },
  ],
});
