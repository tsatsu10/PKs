/* global process */
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (spec 2c, T4). They need a real Supabase stack (auth + REST), so they run in
 * CI after `supabase start`, against a production build served by `vite preview`.
 * Build first with the stack's VITE_SUPABASE_* values; see e2e/README.md.
 */
const PORT = 4173;
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  // `*.e2e.ts`, not `*.spec.ts`, so Vitest never picks these files up.
  testMatch: /.*\.e2e\.ts$/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts$/ },
    {
      name: 'chromium',
      testIgnore: [/screens\.e2e\.ts/],
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },
      dependencies: ['setup'],
    },
    {
      name: 'a11y-mobile',
      testMatch: /a11y\.e2e\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
        storageState: 'e2e/.auth/user.json',
      },
      dependencies: ['setup'],
    },
    // Screenshot harness (see screens.e2e.ts): two dedicated users, then every screen.
    { name: 'screens-setup', testMatch: /screens\.setup\.ts$/ },
    {
      name: 'screens',
      testMatch: /screens\.e2e\.ts$/,
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['screens-setup'],
    },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort --host 127.0.0.1`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
