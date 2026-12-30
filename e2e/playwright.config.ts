import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const APP = 'http://127.0.0.1:4181';
const SITE = 'http://127.0.0.1:4182';

// Run through `pnpm test:e2e`, which builds the app and the website first (see README.md).
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 4),
  // A test that passes only sometimes is a problem to fix, not to repeat.
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  // Outside the repository, so pictures never reach Git.
  outputDir: join(tmpdir(), 'pehlook-e2e-results'),
  use: {
    channel: 'chrome',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'app',
      testMatch: 'app/**/*.spec.ts',
      use: { baseURL: APP, viewport: { width: 375, height: 812 } },
    },
    {
      name: 'site-phone',
      testMatch: 'site/**/*.spec.ts',
      use: { baseURL: SITE, viewport: { width: 360, height: 780 } },
    },
    {
      name: 'site-computer',
      testMatch: 'site/**/*.spec.ts',
      use: { baseURL: SITE, viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: [
    { command: 'node serve.ts ../apps/mobile/dist-web 4181 app', url: APP },
    { command: 'node serve.ts ../apps/web/out 4182', url: SITE },
  ],
});
