import { expect, HEALTH, test, words } from '../../helpers';

for (const [locale, browserLocale] of [
  ['en', 'en-IN'],
  ['hi', 'hi-IN'],
] as const) {
  test.describe(locale, () => {
    test.use({ locale: browserLocale });
    const t = words[locale];

    test('says it is checking until the service answers', async ({ page }) => {
      let answer = () => {};
      const held = new Promise<void>((resolve) => (answer = resolve));
      await page.route(HEALTH, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto('/home');
      await expect(page.getByText(t['service.checking'])).toBeVisible();
      await expect(page.getByRole('button', { name: t['app.tryAgain'] })).toHaveCount(0);
      answer();
      await expect(page.getByText(t['service.ok'])).toBeVisible();
    });

    test('a failing server is reported, and Try again recovers', async ({ page, allowError }) => {
      allowError(/Failed to load resource/);
      await page.route(HEALTH, (route) =>
        route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/problem+json',
          body: JSON.stringify({ code: 'SERVER_ERROR' }),
        }),
      );
      await page.goto('/home');
      await expect(page.getByText(t['service.down'])).toBeVisible({ timeout: 20_000 });
      await page.unroute(HEALTH);
      await page.getByRole('button', { name: t['app.tryAgain'] }).click();
      await expect(page.getByText(t['service.ok'])).toBeVisible();
      await expect(page.getByRole('button', { name: t['app.tryAgain'] })).toHaveCount(0);
    });

    test('Home can be opened again directly, with nothing but this language', async ({ page }) => {
      await page.goto('/home');
      await expect(page.getByText(t['service.ok'])).toBeVisible();
      await page.reload();
      await expect(page.getByText(t['service.ok'])).toBeVisible();
      await expect(page.getByText(t['home.empty'])).toBeVisible();
      await expect(page.locator('body')).toHaveText(
        t['home.title'] + t['service.ok'] + t['home.empty'],
        { useInnerText: false },
      );
    });

    test('the opening and Home fit a small phone', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      const fits = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('[dir=auto],[role=button]')]
            .filter((part) => {
              const box = part.getBoundingClientRect();
              return box.left < 0 || box.right > 320 || box.top < 0 || box.bottom > 568;
            })
            .map((part) => part.textContent),
        );
      await page.goto('/');
      const onward = page.getByRole('button', { name: t['app.continue'] });
      await expect(onward).toBeVisible();
      expect(await fits()).toEqual([]);
      await onward.click();
      await expect(page.getByText(t['service.ok'])).toBeVisible();
      await expect(onward).toHaveCount(0);
      expect(await fits()).toEqual([]);
    });

    test('the keyboard alone gets from the opening to Home', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('button', { name: t['app.continue'] })).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name: t['app.continue'] })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/home$/);
    });
  });
}

test.describe('a phone set to Tamil', () => {
  test.use({ locale: 'ta-IN' });

  test('gets English', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(words.en['app.tagline'])).toBeVisible();
  });
});

test('Back from Home does not return to the opening', async ({ page }) => {
  await page.goto('about:blank');
  await page.goto('/');
  await page.getByRole('button', { name: words.en['app.continue'] }).click();
  await expect(page).toHaveURL(/\/home$/);
  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});
