import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:4174',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node e2e/start-test-server.js',
      url: 'http://127.0.0.1:5001/api/health',
      env: { E2E_SERVER_PORT: '5001' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'npm run preview -- --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
      env: { ALERTLENS_API_PROXY_TARGET: 'http://127.0.0.1:5001' },
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
