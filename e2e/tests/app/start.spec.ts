import { expect, HEALTH, test, words } from '../../helpers';

for (const [locale, browserLocale] of [
  ['en', 'en-IN'],
  ['hi', 'hi-IN'],
] as const) {
  test.describe(locale, () => {
    test.use({ locale: browserLocale });
    const t = words[locale];

    test('opens, continues to Home and reaches the real service', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { name: t['app.name'] })).toBeVisible();
      await expect(page.getByText(t['app.tagline'])).toBeVisible();
      await page.getByRole('button', { name: t['app.continue'] }).click();
      await expect(page.getByRole('heading', { name: t['home.title'] })).toBeVisible();
      await expect(page.getByText(t['service.ok'])).toBeVisible();
    });
  });
}

test('says when the service is down, and Try again recovers', async ({ page, allowError }) => {
  const t = words.en;
  allowError(/Failed to load resource/);
  await page.route(HEALTH, (route) => route.abort());
  await page.goto('/home');
  // The app tries four times, waiting longer each time, before it gives up.
  await expect(page.getByText(t['service.down'])).toBeVisible({ timeout: 20_000 });
  await page.unroute(HEALTH);
  await page.getByRole('button', { name: t['app.tryAgain'] }).click();
  await expect(page.getByText(t['service.ok'])).toBeVisible();
});
