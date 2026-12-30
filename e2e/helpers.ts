import { test as base, expect } from '@playwright/test';
import en from '../packages/shared/i18n/en.json' with { type: 'json' };
import hi from '../packages/shared/i18n/hi.json' with { type: 'json' };

export { expect };

/** The words a person should see, from the same files the app and website use. */
export const words = { en, hi };

export const HEALTH = '**/functions/v1/health';

/** Fails a test on any page error or console error, unless the test expects it with `allowError`. */
export const test = base.extend<{ allowError: (pattern: RegExp) => void }>({
  allowError: [
    async ({ page }, use) => {
      const allowed: RegExp[] = [];
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use((pattern) => allowed.push(pattern));
      expect(errors.filter((text) => !allowed.some((pattern) => pattern.test(text)))).toEqual([]);
    },
    { auto: true },
  ],
});
