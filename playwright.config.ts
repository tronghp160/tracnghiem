import { defineConfig } from '@playwright/test';

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

// e2e runs against its own throw-away PGlite database (reset by e2e/reset-db.mjs before the server starts).
const serverEnv = {
  PGLITE_DIR: '.data/pglite-e2e',
  BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-1234567890',
  BETTER_AUTH_URL: BASE_URL,
  NEXT_PUBLIC_APP_URL: BASE_URL,
  ADMIN_EMAILS: 'admin-e2e@onnhanh.test',
  AUTH_RATE_LIMIT: 'off',
  DATABASE_URL: '',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    // use the Edge / Chrome that is already installed (no browser download needed)
    channel: process.env.E2E_BROWSER ?? 'msedge',
    trace: 'retain-on-failure',
    locale: 'vi-VN',
  },
  webServer: {
    command: process.env.E2E_DEV
      ? `node e2e/reset-db.mjs && pnpm exec next dev -p ${PORT}`
      : `node e2e/reset-db.mjs && pnpm exec next build && pnpm exec next start -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !!process.env.E2E_REUSE,
    timeout: 240_000,
    env: serverEnv,
  },
});
