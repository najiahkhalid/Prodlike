import { defineConfig, devices } from '@playwright/test';

/**
 * Report screenshots (Assignment 3): every main page at desktop and phone width, with realistic data.
 * Not part of CI. Needs a fresh, migrated + seeded database, `pnpm build`, Docker and the scenario images:
 *
 *   SHOTS_DATABASE_URL=postgresql://…/prodlike_shots SHOTS_DIR=… \
 *     pnpm --filter @prodlike/e2e exec playwright test -c screenshots.config.ts
 *
 * The seeded admin must be admin@prodlike.local / change-me-please (the README defaults).
 */
const DB =
  process.env.SHOTS_DATABASE_URL ??
  'postgresql://prodlike:prodlike@localhost:5432/prodlike_shots?schema=public';
const SECRET = 'shots-secret-0123456789abcdef';

export default defineConfig({
  testDir: './screenshots',
  workers: 1,
  timeout: 10 * 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3200',
    channel: process.env.PW_CHANNEL,
    colorScheme: 'light',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } }],
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '../apps/api',
      url: 'http://localhost:4200/health',
      reuseExistingServer: true,
      env: {
        DATABASE_URL: DB,
        API_PORT: '4200',
        JWT_ACCESS_SECRET: SECRET,
        WEB_ORIGIN: 'http://localhost:3200',
        APP_URL: 'http://localhost:3200',
        COOKIE_SECURE: 'false',
        AUTH_RATE_LIMIT: '1000',
        SCENARIOS_AUTO_PUBLISH: 'true',
        SANDBOX_POOL_SIZE: '1',
        ENGINE_TIME_SCALE: '0.5',
      },
    },
    {
      command: 'pnpm exec next start -p 3200',
      cwd: '../apps/web',
      url: 'http://localhost:3200',
      reuseExistingServer: true,
      env: { API_INTERNAL_URL: 'http://localhost:4200', JWT_ACCESS_SECRET: SECRET, REALTIME_PORT: '4200' },
    },
  ],
});
