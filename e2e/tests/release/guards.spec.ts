import { expect, test, words } from '../../helpers';

const t = words.en;

for (const path of ['/design/lilac', '/design/glass', '/design/camera', '/design/r1-home']) {
  test(`${path} opens the first screen instead`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('button', { name: t['app.continue'] })).toBeVisible();
    await expect(page).toHaveURL(/:\d+\/$/);
  });
}

for (const path of ['/_sitemap', '/nothing/here']) {
  test(`${path} says the page is missing, and leads back`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByText(t['notFound.title'])).toBeVisible();
    await expect(page.getByText(/sitemap|unmatched/i)).toHaveCount(0);
    await page.getByRole('button', { name: t['notFound.start'] }).click();
    await expect(page.getByRole('button', { name: t['app.continue'] })).toBeVisible();
  });
}

test.describe('in Hindi', () => {
  test.use({ locale: 'hi-IN' });

  test('the missing page is written in Hindi, and leads back', async ({ page }) => {
    await page.goto('/nothing/here');
    await expect(page.getByRole('heading', { name: words.hi['notFound.title'] })).toBeVisible();
    await page.getByRole('button', { name: words.hi['notFound.start'] }).click();
    await expect(page.getByRole('button', { name: words.hi['app.continue'] })).toBeVisible();
  });
});
