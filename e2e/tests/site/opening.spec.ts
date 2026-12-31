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
    const again = page.getByRole('button', { name: t['app.tryAgain'] });
    await again.click();
    await expect(page.getByRole('status')).toHaveText(t['service.down']);
    await page.unroute(HEALTH);
    await again.click();
    await expect(page.getByRole('status')).toHaveText(t['service.ok']);
    await expect(again).toHaveCount(0);
  });
}

for (const path of ['/design', '/design/dashboard', '/nothing/here']) {
  test(`${path} is not published, and says so in both languages`, async ({ page, allowError }) => {
    allowError(/Failed to load resource/);
    await page.goto(path);
    for (const t of [words.en, words.hi]) {
      await expect(page.getByText(t['notFound.title'])).toBeVisible();
    }
    await expect(page.getByRole('button')).toHaveCount(0);
    for (const link of await page.getByRole('link').all()) {
      await expect(link).toHaveCSS('text-decoration-line', 'none');
    }
    await page.getByRole('link', { name: words.hi['notFound.start'] }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  });
}
