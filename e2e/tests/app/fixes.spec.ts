import { expect, HEALTH, test, words } from '../../helpers';

/** Problems found in the review of phase 1, so they can't come back. */
const t = words.en;

test('a service that never answers is reported, with a way to try again', async ({ page }) => {
  test.slow();
  let calls = 0;
  await page.route(HEALTH, () => {
    calls += 1;
  });
  await page.goto('/home');
  await expect(page.getByText(t['service.checking'])).toBeVisible();
  await expect(page.getByText(t['service.down'])).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: t['app.tryAgain'] })).toBeVisible();
  expect(calls, 'asked once, then once more').toBe(2);
});

test('a browser that thinks it is offline still gets an answer', async ({ page, allowError }) => {
  allowError(/Failed to load resource/);
  await page.goto('/');
  await expect(page.getByRole('button', { name: t['app.continue'] })).toBeVisible();
  // Only the service is cut off. The page's own files are on a phone already.
  await page.route(HEALTH, (route) => route.abort());
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByRole('button', { name: t['app.continue'] }).click();
  await expect(page.getByText(t['service.down'])).toBeVisible();
  await page.unroute(HEALTH);
  await page.getByRole('button', { name: t['app.tryAgain'] }).click();
  await expect(page.getByText(t['service.ok'])).toBeVisible();
});

test('the keyboard moves both sliders', async ({ page }) => {
  await page.goto('/design/glass');
  const range = page.getByRole('slider', { name: t['chart.range'] });
  await range.focus();
  await page.keyboard.press('Home');
  await expect(range).toHaveAttribute('aria-valuetext', 'Jan – Mar');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(range).toHaveAttribute('aria-valuetext', 'Jan – Apr');
  await page.keyboard.press('End');
  await expect(range).toHaveAttribute('aria-valuetext', 'Apr – Jul');
  await expect(range).toHaveCSS('outline-width', '2px');

  const compare = page.getByRole('slider', { name: t['ui.compare'] });
  await compare.focus();
  await page.keyboard.press('ArrowRight');
  await expect(compare).toHaveAttribute('aria-valuenow', '60');
  await page.keyboard.press('Home');
  await expect(compare).toHaveAttribute('aria-valuenow', '0');
  await page.keyboard.press('End');
  await expect(compare).toHaveAttribute('aria-valuenow', '100');
});

test('the start of the range can be dragged by itself, and stops at the first month', async ({
  page,
}) => {
  await page.goto('/design/glass');
  const range = page.getByRole('slider', { name: t['chart.range'] });
  await range.scrollIntoViewIfNeeded();
  await expect(range).toHaveAttribute('aria-valuetext', 'Mar – May');
  const box = (await range.boundingBox())!;
  const step = box.width / 6;
  // Just inside the start of the chosen months, then far off the left edge.
  await page.mouse.move(box.x + 2.05 * step, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 1.05 * step, box.y + 10, { steps: 6 });
  await expect(range).toHaveAttribute('aria-valuetext', 'Feb – May');
  await page.mouse.move(box.x - 300, box.y + 10, { steps: 6 });
  await expect(range).toHaveAttribute('aria-valuetext', 'Jan – May');
  await page.mouse.up();
});

// UI/UX section 9.5, and the same rule as for buttons: a click or a drag is not the keyboard.
for (const name of [t['chart.range'], t['ui.compare']]) {
  test(`${name}: a mouse click leaves no keyboard outline`, async ({ page }) => {
    await page.goto('/design/glass');
    const slider = page.getByRole('slider', { name });
    await slider.click();
    await expect(slider).toBeFocused();
    await expect(slider).toHaveCSS('outline-width', '0px');
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveCSS('outline-width', '2px');
  });
}

test('Escape closes the drop-down and keeps the focus on it', async ({ page }) => {
  await page.goto('/design/glass');
  const top = page.getByRole('button', { name: 'Time: Last month' });
  await top.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'This month' })).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('radio', { name: 'This month' })).toHaveCount(0);
  await expect(top).toBeFocused();
});

test('card titles are second-level headings', async ({ page }) => {
  await page.goto('/design/glass');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 2, name: 'Cane Sofa' }).first()).toBeVisible();
});

for (const width of [320, 375]) {
  test(`at ${width} wide the picture in a card covers no figure`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('/design/lilac');
    const open = page.getByRole('button', { name: 'Open Cane Sofa' });
    await expect(open).toBeVisible();
    const gaps = await open.evaluate((button) => {
      const inner = button.parentElement!.parentElement!;
      const picture = inner.querySelector('svg[width="96"]')!.getBoundingClientRect();
      const checks = [...inner.querySelectorAll('[dir=auto]')]
        .find((part) => part.textContent === 'Checks')!
        .getBoundingClientRect();
      return [picture.left - checks.right, button.getBoundingClientRect().left - picture.right];
    });
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(0);
  });
}

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const name of [t['chart.range'], t['ui.compare']]) {
    test(`${name}: up scrolls the page, sideways moves it, also just beside the bar`, async ({
      page,
    }) => {
      await page.goto('/design/glass');
      const slider = page.getByRole('slider', { name });
      const finger = await page.context().newCDPSession(page);
      const swipe = async (below: number, x: number, y: number) => {
        // A page that still glides from the last swipe would take this one as a stop.
        await slider.evaluate(async (part) => {
          for (let still = 0, last = NaN; still < 10;) {
            await new Promise(requestAnimationFrame);
            const { top } = part.getBoundingClientRect();
            still = top === last ? still + 1 : 0;
            last = top;
          }
          part.scrollIntoView({ block: 'center' });
        });
        const box = (await slider.boundingBox())!;
        const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 + below };
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', part: number) =>
          finger.send('Input.dispatchTouchEvent', {
            type,
            touchPoints:
              type === 'touchEnd' ? [] : [{ x: from.x + x * part, y: from.y + y * part }],
          });
        await touch('touchStart', 0);
        for (let step = 1; step <= 15; step++) await touch('touchMove', step / 15);
        await touch('touchEnd', 1);
        return box.y;
      };
      // The range has two ends, and only its text names both.
      const value = () =>
        slider.evaluate((part) => part.ariaValueText ?? part.getAttribute('aria-valuenow'));
      const before = await value();

      const top = await swipe(0, 12, -200);
      await expect.poll(async () => (await slider.boundingBox())!.y).toBeLessThan(top - 100);
      expect(await value()).toBe(before);

      // The bar is 20 high, so this lands 10 under it.
      await swipe(20, 120, 0);
      await expect.poll(value).not.toBe(before);

      // The library forgot the setting after a change, so scroll again: this time downwards.
      const after = await value();
      const lower = await swipe(0, 12, 200);
      await expect.poll(async () => (await slider.boundingBox())!.y).toBeGreaterThan(lower + 100);
      expect(await value()).toBe(after);
    });
  }
});
