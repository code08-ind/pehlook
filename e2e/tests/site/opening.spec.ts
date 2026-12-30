import { expect, HEALTH, test, words } from '../../helpers';

for (const [locale, path] of [
  ['en', '/'],
  ['hi', '/hi'],
] as const) {
  const t = words[locale];

  test(`${locale}: shows the opening page and reaches the real service`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.getByRole('heading', { name: t['app.name'] })).toBeVisible();
    await expect(page.getByText(t['app.tagline'])).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(t['service.ok']);
    const tooWide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(tooWide).toBe(0);
  });

  test(`${locale}: says when the service is down`, async ({ page, allowError }) => {
    allowError(/Failed to load resource/);
    await page.route(HEALTH, (route) => route.abort());
    await page.goto(path);
    await expect(page.getByRole('status')).toHaveText(t['service.down']);
  });
}

test('the page of example parts is not published', async ({ page }) => {
  await page.goto('/design');
  await expect(page.getByText('could not be found')).toBeVisible();
  await expect(page.getByRole('button')).toHaveCount(0);
});
