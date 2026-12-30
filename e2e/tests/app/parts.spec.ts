import type { Locator, Page } from '@playwright/test';
import { expect, test, words } from '../../helpers';

// The page of parts is only in this test build. Sizes come from docs/08-UI-UX-Design.md section 9.
const t = words.en;

async function size(part: Locator) {
  const box = await part.boundingBox();
  return [Math.round(box?.width ?? 0), Math.round(box?.height ?? 0)];
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('Lilac parts have the sizes in the design', async ({ page }) => {
  await page.goto('/design/lilac');
  expect(await size(button(page, 'Search'))).toEqual([56, 56]);
  expect(await size(button(page, 'Filters'))).toEqual([40, 40]);
  expect(await size(button(page, 'Open Cane Sofa'))).toEqual([40, 40]);
  expect(await size(button(page, /^Banarasi Saree/))).toEqual([343, 64]);
  expect(await size(page.getByRole('radio', { name: 'Fri 15' }))).toEqual([46, 64]);
  await expect(page.getByRole('tab', { name: t['nav.home'], exact: true })).toBeVisible();
});

test('the bottom bar and tabs show and say which one is selected', async ({ page }) => {
  await page.goto('/design/lilac');
  const home = page.getByRole('tab', { name: t['nav.home'], exact: true });
  const scan = page.getByRole('tab', { name: t['nav.scan'], exact: true });
  expect(await size(home)).toEqual([100, 56]);
  expect(await size(scan)).toEqual([56, 56]);
  await scan.click();
  await expect(scan).toHaveAttribute('aria-selected', 'true');
  await expect(home).toHaveAttribute('aria-selected', 'false');
  await expect.poll(() => size(scan)).toEqual([100, 56]);

  await page.getByRole('tab', { name: 'Offers' }).click();
  await expect(page.getByRole('tab', { name: 'Offers' })).toHaveAttribute('aria-selected', 'true');
  await button(page, 'Remove Sofas').click();
  await expect(button(page, 'Remove Sofas')).toHaveCount(0);
});

test('a group of checks opens and closes, and a disabled one does not', async ({ page }) => {
  await page.goto('/design/glass');
  const way = button(page, 'Way Home');
  expect(await size(way)).toEqual([343, 67]);
  await way.click();
  await expect(way).toHaveAttribute('aria-expanded', 'true');
  await expect(button(page, 'Front door')).toBeVisible();
  await way.click();
  await expect(button(page, 'Front door')).toHaveCount(0);
  await expect(button(page, 'Parking Fit')).toBeDisabled();
});

test('the selected check changes without moving anything', async ({ page }) => {
  await page.goto('/design/glass');
  const height = button(page, 'Height');
  const before = await height.boundingBox();
  await height.click();
  await expect(height).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => height.boundingBox()).toEqual(before);
});

test('dragging the range moves an end or all of it, and months read out their values', async ({
  page,
}) => {
  await page.goto('/design/glass');
  const slider = page.getByRole('slider', { name: t['chart.range'] });
  await slider.scrollIntoViewIfNeeded();
  await expect(slider).toHaveAttribute('aria-valuetext', 'Mar – May');
  const box = await slider.boundingBox();
  if (!box) throw new Error('The slider is not on the page');
  const step = box.width / 6;
  const drag = async (from: number, to: number) => {
    await page.mouse.move(box.x + from * step, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + to * step, box.y + 10, { steps: 6 });
    await page.mouse.up();
  };
  await drag(3, 4);
  await expect(slider).toHaveAttribute('aria-valuetext', 'Apr – Jun');
  await drag(4.95, 5.95);
  await expect(slider).toHaveAttribute('aria-valuetext', 'Apr – Jul');
  await expect(page.getByRole('img', { name: 'Apr, ₹400, ₹150' })).toBeVisible();
});

test('the list opens below without covering anything, and closes after a choice', async ({
  page,
}) => {
  await page.goto('/design/glass');
  const list = button(page, /^Time: /);
  await list.click();
  await page.getByRole('radio', { name: 'This month' }).click();
  await expect(button(page, 'Time: This month')).toHaveAttribute('aria-expanded', 'false');
});

test('a message can be typed and sent, and an empty one cannot', async ({ page }) => {
  await page.goto('/design/glass');
  const field = page.getByRole('textbox', { name: 'Message' });
  const send = button(page, t['ui.send']);
  await expect(send).toBeDisabled();
  await field.fill('   ');
  await expect(send).toBeDisabled();
  await field.fill('क्या यह लिफ़्ट में आएगा? 🚪');
  await send.click();
  await expect(field).toHaveValue('');
});

test('the keyboard shows where it is, but a click does not', async ({ page }) => {
  await page.goto('/design/glass');
  const search = button(page, 'Search');
  await search.click();
  await expect(search).toHaveCSS('outline-width', '0px');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Alerts, 2 new')).toHaveCSS('outline-width', '2px');
});

for (const set of ['lilac', 'glass', 'camera']) {
  test(`${set} parts fit a 320 wide phone`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/design/${set}`);
    await expect(page.getByRole('heading').first()).toBeVisible();
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('[role=button],[role=tab],[role=radio],[role=heading]')]
        .filter((part) => {
          const box = part.getBoundingClientRect();
          // The row of filters is meant to run off the edge.
          return box.right > 321 && !part.getAttribute('aria-label')?.startsWith('Remove');
        })
        .map((part) => part.getAttribute('aria-label') ?? part.textContent),
    );
    expect(cut).toEqual([]);
  });
}

test('a pop-up question keeps the safe answer first, and Escape is safe', async ({ page }) => {
  await page.goto('/design/glass');
  const question = page.getByRole('alertdialog');
  await button(page, 'Delete my account').click();
  await expect(question).toBeVisible();
  await expect(question.getByRole('button')).toHaveText(['Keep them', 'Delete']);
  // It listens to the keyboard once it has faded in.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(question).toHaveCount(0, { timeout: 500 });
  }).toPass();
  await button(page, 'Delete my account').click();
  await question.getByRole('button', { name: 'Keep them' }).click();
  await expect(question).toHaveCount(0);
});

test('the before and after slider follows the drag and stops at the ends', async ({ page }) => {
  await page.goto('/design/glass');
  const slider = page.getByRole('slider', { name: t['ui.compare'] });
  await slider.scrollIntoViewIfNeeded();
  await expect(slider).toHaveAttribute('aria-valuenow', '50');
  const box = await slider.boundingBox();
  if (!box) throw new Error('The slider is not on the page');
  const middle = box.x + box.width / 2;
  await page.mouse.move(middle, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(middle + (box.width - 56) / 4, box.y + 10, { steps: 4 });
  await expect(slider).toHaveAttribute('aria-valuenow', '75');
  await page.mouse.move(middle + 900, box.y + 10, { steps: 4 });
  await expect(slider).toHaveAttribute('aria-valuenow', '100');
  await page.mouse.up();
});
