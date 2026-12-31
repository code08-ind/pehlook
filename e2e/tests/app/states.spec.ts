// States and layout rules on the page of parts: UI/UX sections 5, 7.3, 9.5 and 12.
import type { Locator, Page } from '@playwright/test';
import { expect, test, words } from '../../helpers';

const t = words.en;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const style = (part: Locator, property: string) =>
  part.evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);

test('a pressed control shrinks to 97% and comes back', async ({ page }) => {
  await page.goto('/design/glass');
  const search = button(page, 'Search');
  await search.hover();
  await page.mouse.down();
  await expect.poll(() => style(search, 'transform')).toBe('matrix(0.97, 0, 0, 0.97, 0, 0)');
  expect(await style(search, 'transition-duration')).toBe('0.12s');
  await page.mouse.up();
  await expect.poll(() => style(search, 'transform')).toBe('matrix(1, 0, 0, 1, 0, 0)');
});

test('a switched off control is faded, says so and ignores the keyboard', async ({ page }) => {
  await page.goto('/design/glass');
  const off = button(page, 'Switched off');
  await expect(off).toBeDisabled();
  await expect(off).toHaveCSS('opacity', '0.4');
  await expect(page.getByRole('button', { name: 'Off', exact: true })).toBeDisabled();
});

test('the keyboard outline is black, 2 thick, with a 2 gap', async ({ page }) => {
  await page.goto('/design/glass');
  const first = button(page, 'Search');
  await expect(first).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await expect(first).toHaveCSS('outline-width', '2px');
  await expect(first).toHaveCSS('outline-color', 'rgb(0, 0, 0)');
  await expect(first).toHaveCSS('outline-offset', '2px');
});

for (const [motion, moving] of [
  ['no-preference', true],
  ['reduce', false],
] as const) {
  test(`loading shapes ${moving ? 'fade' : 'stay still when less motion is asked for'}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto('/design/glass');
    await expect(button(page, 'Search')).toBeVisible();
    const running = () => page.evaluate(() => document.getAnimations().length);
    if (moving) await expect.poll(running).toBeGreaterThan(0);
    else expect(await running()).toBe(0);
  });
}

for (const width of [320, 375]) {
  for (const set of ['lilac', 'glass', 'camera']) {
    test(`no two controls on the ${set} page overlap, ${width} wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.goto(`/design/${set}`);
      await expect(page.getByRole('button').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const overlaps = await page.evaluate(() => {
        // The bottom bar floats over the page, which scrolls under it.
        const parts = [
          ...document.querySelectorAll(
            '[role=button],[role=radio],[role=switch],[role=slider],[role=heading],textarea',
          ),
        ].filter((part) => !part.closest('[role=tablist]'));
        const name = (part: Element) => part.getAttribute('aria-label') ?? part.textContent;
        return parts.flatMap((a, i) =>
          parts.slice(i + 1).flatMap((b) => {
            if (a.contains(b) || b.contains(a)) return [];
            const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
            const across = Math.min(p.right, q.right) - Math.max(p.left, q.left);
            const down = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
            return across > 1 && down > 1 ? [`${name(a)} / ${name(b)}`] : [];
          }),
        );
      });
      expect(overlaps).toEqual([]);
    });
  }
}

test('buttons in a group are separate, with 8 between them', async ({ page }) => {
  await page.goto('/design/glass');
  const gaps = async (group: Locator, role: 'button' | 'radio') => {
    const boxes: { x: number; width: number }[] = [];
    for (const part of await group.getByRole(role).all()) boxes.push((await part.boundingBox())!);
    return boxes.slice(1).map((box, i) => Math.round(box.x - boxes[i]!.x - boxes[i]!.width));
  };
  const periods = page.getByRole('radiogroup', { name: t['chart.range'] });
  await expect(periods.getByRole('radio')).toHaveCount(3);
  expect(await gaps(periods, 'radio')).toEqual([8, 8]);
  expect(await gaps(page.getByRole('group', { name: 'Example buttons' }), 'button')).toEqual([
    8, 8,
  ]);
  await page.goto('/design/camera');
  const controls = page.getByRole('group', { name: 'Camera controls' });
  await expect(controls.getByRole('button')).toHaveCount(4);
  expect(await gaps(controls, 'button')).toEqual([8, 8, 8]);
});

for (const set of ['lilac', 'glass', 'camera', 'r3-chart']) {
  test(`every control on the ${set} page has a name`, async ({ page }) => {
    await page.goto(`/design/${set}`);
    await expect(page.getByRole('button').first()).toBeVisible();
    const nameless = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '[role=button],[role=tab],[role=radio],[role=switch],[role=slider],textarea,input',
        ),
      ]
        .filter((part) => !(part.getAttribute('aria-label') || part.textContent?.trim()))
        .map((part) => part.outerHTML.slice(0, 160)),
    );
    expect(nameless).toEqual([]);
  });
}

test.describe('in Hindi', () => {
  test.use({ locale: 'hi-IN' });
  const hi = words.hi;

  test('trust labels, answers, errors and chart buttons are written in Hindi', async ({ page }) => {
    await page.goto('/design/glass');
    for (const key of [
      'trust.measured',
      'trust.confirmedMaker',
      'trust.confirmedShop',
      'trust.estimated',
      'trust.unknown',
      'answer.fits',
      'answer.works',
      'answer.unsure',
      'answer.doesntFit',
      'answer.wontWork',
    ] as const) {
      await expect(page.getByText(hi[key], { exact: true })).toBeVisible();
    }
    await expect(page.getByRole('alert')).toContainText(hi['service.down']);
    for (const key of ['chart.week', 'chart.month', 'chart.year'] as const) {
      await expect(page.getByRole('radio', { name: hi[key], exact: true })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: hi['ui.send'] })).toBeDisabled();
    await expect(page.getByRole('slider', { name: hi['ui.compare'] })).toBeVisible();
  });

  test('the bottom bar is named in Hindi', async ({ page }) => {
    await page.goto('/design/lilac');
    const bar = page.getByRole('tablist', { name: hi['nav.label'] });
    for (const key of ['nav.home', 'nav.scan', 'nav.menu'] as const) {
      await expect(bar.getByRole('tab', { name: hi[key], exact: true })).toBeVisible();
    }
  });
});

test('a chosen day, tab and period are said, and only one at a time', async ({ page }) => {
  await page.goto('/design/lilac');
  await page.getByRole('radio', { name: 'Sun 17' }).click();
  await expect(page.getByRole('radio', { checked: true })).toHaveAccessibleName('Sun 17');
  const tabs = page.getByRole('tablist', { name: 'Product' });
  await tabs.getByRole('tab', { name: 'Details' }).click();
  await expect(tabs.getByRole('tab', { selected: true })).toHaveText('Details');
  await expect(button(page, 'More actions')).toBeDisabled();

  await page.goto('/design/glass');
  const periods = page.getByRole('radiogroup', { name: t['chart.range'] });
  await periods.getByRole('radio', { name: t['chart.year'] }).click();
  await expect(periods.getByRole('radio', { checked: true })).toHaveText(t['chart.year']);
  const bell = page.getByRole('switch', { name: 'Alert for pink' });
  await expect(bell).not.toBeChecked();
  await bell.click();
  await expect(bell).toBeChecked();
  await bell.click();
  await expect(bell).not.toBeChecked();
  await expect(page.getByRole('progressbar', { name: 'Colour match' })).toHaveAttribute(
    'aria-valuetext',
    '65 of 100',
  );
});

test('the Lilac question slides up, and both answers close it', async ({ page }) => {
  await page.goto('/design/lilac');
  const question = page.getByRole('alertdialog', { name: 'Share this sofa?' });
  for (const answer of ['Not now', 'Share']) {
    await button(page, 'Share').first().click();
    await expect(question.getByRole('button')).toHaveText(['Not now', 'Share']);
    await question.getByRole('button', { name: answer }).click();
    await expect(question).toHaveCount(0);
  }
});

test('a tap outside a question does nothing', async ({ page }) => {
  await page.goto('/design/glass');
  await button(page, 'Delete my account').click();
  const question = page.getByRole('alertdialog');
  await expect(question).toBeVisible();
  await page.mouse.click(5, 5);
  await page.waitForTimeout(500); // Longer than the fade, so a closing question would be gone.
  await expect(question).toBeVisible();
});

test('the camera has named controls, and a disabled one', async ({ page }) => {
  await page.goto('/design/camera');
  await expect(page.getByRole('heading', { name: 'Scan a tag' })).toBeVisible();
  await expect(button(page, 'Paste a link')).toBeDisabled();
  const controls = page.getByRole('group', { name: 'Camera controls' }).getByRole('button');
  // The red one that closes is last.
  await expect(controls.last()).toHaveAccessibleName(t['ui.close']);
  await controls.last().click();
  await expect(page.getByRole('alert')).toBeVisible();
});

// UI/UX section 5: with higher contrast, the weak colours become ink.
for (const [contrast, label, time] of [
  ['no-preference', 'rgb(98, 91, 108)', 'rgb(147, 147, 147)'],
  ['more', 'rgb(19, 19, 19)', 'rgb(0, 0, 0)'],
] as const) {
  test(`weak label and message time colours, contrast ${contrast}`, async ({ page }) => {
    await page.emulateMedia({ contrast });
    await page.goto('/design/lilac');
    await expect(page.getByText('Furniture', { exact: true })).toHaveCSS('color', label);
    await page.goto('/design/glass');
    await expect(page.getByText('07:21 AM')).toHaveCSS('color', time);
    // White words over a photo get a black backing.
    await page.goto('/design/camera');
    const backing = page.getByRole('heading', { name: 'Scan a tag' }).locator('..');
    await expect(backing).toHaveCSS(
      'background-color',
      contrast === 'more' ? 'rgb(0, 0, 0)' : 'rgba(0, 0, 0, 0)',
    );
  });
}

test('with higher contrast the grey example words in the message field become ink', async ({
  page,
}) => {
  await page.emulateMedia({ contrast: 'more' });
  await page.goto('/design/glass');
  const field = page.getByRole('textbox', { name: 'Message' });
  await expect(field).toBeVisible();
  const colour = () => field.evaluate((node) => getComputedStyle(node, '::placeholder').color);
  await expect.poll(colour).toBe('rgb(0, 0, 0)');
});
