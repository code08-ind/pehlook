import { expect, HEALTH, test, words } from '../../helpers';

const cors = { 'access-control-allow-origin': '*' };

for (const [locale, path] of [
  ['en', '/'],
  ['hi', '/hi'],
] as const) {
  const t = words[locale];

  test(`${locale}: says it is checking until the service answers`, async ({ page }) => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route(HEALTH, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(path);
    await expect(page.getByRole('status')).toHaveText(t['service.checking']);
    answer();
    await expect(page.getByRole('status')).toHaveText(t['service.ok']);
  });

  test(`${locale}: a failing server is reported`, async ({ page, allowError }) => {
    allowError(/Failed to load resource/);
    await page.route(HEALTH, (route) => route.fulfill({ status: 503, headers: cors }));
    await page.goto(path);
    await expect(page.getByRole('status')).toHaveText(t['service.down']);
  });

  test(`${locale}: gives up on a server that never answers, after 5 seconds`, async ({ page }) => {
    await page.route(HEALTH, () => {});
    await page.goto(path);
    const status = page.getByRole('status');
    await expect(status).toHaveText(t['service.checking']);
    await expect(status).toHaveText(t['service.down'], { timeout: 8_000 });
  });

  test(`${locale}: Try again works from the keyboard, and says it is checking again`, async ({
    page,
  }) => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    let calls = 0;
    // The first call is never answered. The second waits until the test lets it go.
    await page.route(HEALTH, async (route) => {
      if (++calls === 1) return;
      await held;
      await route.continue();
    });
    await page.goto(path);
    const status = page.getByRole('status');
    const again = page.getByRole('button', { name: t['app.tryAgain'] });
    await expect(status).toHaveText(t['service.checking']);
    await expect(again).toHaveCount(0);
    await expect(status).toHaveText(t['service.down'], { timeout: 8_000 });
    await again.focus();
    await page.keyboard.press('Enter');
    await expect(status).toHaveText(t['service.checking']);
    await expect(again).toHaveCount(0);
    answer();
    await expect(status).toHaveText(t['service.ok']);
    expect(calls).toBe(2);
  });

  test(`${locale}: has its title and description, asks not to be listed and fits 320`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    await expect(page).toHaveTitle(t['app.name']);
    await expect(page.locator('meta[name=description]')).toHaveAttribute(
      'content',
      t['app.tagline'],
    );
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
    await expect(page.getByRole('status')).toHaveText(t['service.ok']);
    const tooWide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(tooWide).toBe(0);
  });
}

test('an unknown address answers 404', async ({ page, allowError }) => {
  allowError(/Failed to load resource/);
  for (const path of ['/no-such-page', '/hi/no-such-page', '/design/no-such-page']) {
    expect((await page.goto(path))?.status(), path).toBe(404);
  }
});

// The page showing every part is not published, but its style sheet is. These put a part on the
// opening page, to check the states in UI/UX section 9.5 as they are shipped.
test('shipped buttons show pressed, keyboard and switched off states', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    document
      .querySelector('main')!
      .insertAdjacentHTML(
        'beforeend',
        '<button class="ph-button ph-button-black">On</button>' +
          '<button class="ph-button ph-button-black" disabled>Off</button>' +
          '<div class="ph-skeleton" style="width:100px;height:40px"></div>' +
          '<p class="ph-quiet">Quiet</p>',
      );
  });
  await expect(page.getByRole('button', { name: 'Off' })).toHaveCSS('opacity', '0.4');
  const on = page.getByRole('button', { name: 'On' });
  await page.keyboard.press('Tab');
  await expect(on).toBeFocused();
  await expect(on).toHaveCSS('outline-style', 'solid');
  await expect(on).toHaveCSS('outline-width', '2px');
  await expect(on).toHaveCSS('outline-color', 'rgb(0, 0, 0)');
  await expect(on).toHaveCSS('outline-offset', '2px');
  await on.hover();
  await page.mouse.down();
  await expect(on).toHaveCSS('transform', 'matrix(0.97, 0, 0, 0.97, 0, 0)');
  await page.mouse.up();

  await expect(page.locator('.ph-skeleton')).toHaveCSS('animation-name', 'ph-loading');
  await expect(page.locator('.ph-quiet')).toHaveCSS('color', 'rgb(151, 151, 153)');
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
  await expect(page.locator('.ph-skeleton')).toHaveCSS('animation-name', 'none');
  await expect(on).toHaveCSS('transition-property', 'none');
  await expect(page.locator('.ph-quiet')).toHaveCSS('color', 'rgb(0, 0, 0)');
});

// The same places and markup as `LineAreaChart` gives it (apps/web/src/ui/states.test.tsx).
for (const width of [160, 220, 860]) {
  for (const place of [0, 50, 83, 100]) {
    test(`the answer at ${place}% of a chart ${width} wide holds its figure`, async ({ page }) => {
      await page.goto('/');
      const [left, right, outside] = await page.evaluate(
        ([width, place]) => {
          document.querySelector('main')!.insertAdjacentHTML(
            'beforeend',
            `<div id="chart" style="width:${width}px;text-align:left">
              <div class="ph-callout-row" style="padding-left:${place}%">
                <div class="ph-callout" style="transform:translateX(-${place}%)">
                  <strong><span>+24%</span></strong>Previews this week: 23
                </div>
              </div>
            </div>`,
          );
          const box = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect();
          const [chart, callout, figure] = [box('#chart'), box('.ph-callout'), box('#chart span')];
          return [
            figure.left - callout.left,
            callout.right - figure.right,
            Math.max(chart.left - callout.left, callout.right - chart.right),
          ];
        },
        [width, place] as const,
      );
      expect(left).toBeGreaterThanOrEqual(16);
      expect(right).toBeGreaterThanOrEqual(16);
      expect(outside).toBeLessThanOrEqual(0.5);
    });
  }
}

// The gallery page is not published, but its style sheet is (UI/UX section 7.2).
for (const [width, below] of [
  [1024, true],
  [1280, false],
] as const) {
  test(`at ${width} wide the third column is ${below ? 'under' : 'beside'} the others`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const [first, third] = await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div class="gallery-main">' + '<div class="gallery-column">a</div>'.repeat(3) + '</div>',
      );
      return [...document.querySelectorAll('.gallery-column')]
        .filter((_, i) => i !== 1)
        .map((part) => part.getBoundingClientRect().toJSON() as DOMRect);
    });
    if (below) expect(third!.top).toBeGreaterThanOrEqual(first!.bottom);
    else expect(third!.top).toBe(first!.top);
  });
}
