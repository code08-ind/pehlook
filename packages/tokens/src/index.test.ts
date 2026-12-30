import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { chartGeometry, color, gradient, smoothCornerPath, splitByFont, tokensCss } from './index';

test('every colour is in the design document', () => {
  const doc = readFileSync(
    new URL('../../../docs/08-UI-UX-Design.md', import.meta.url),
    'utf8',
  ).toUpperCase();
  const used = [
    ...Object.values(color).flatMap((group) => Object.values(group)),
    ...Object.values(gradient).flatMap(({ stops }) => stops.map(([value]) => value)),
  ];
  expect(used.filter((value) => !doc.includes(value))).toEqual([]);
});

// `pnpm --filter @pehlook/tokens build:css` rewrites the file after a token changes.
test('web.css matches the tokens', async () => {
  await expect(tokensCss()).toMatchFileSnapshot('../web.css');
});

test('shapes stay inside their box and contain real numbers', () => {
  const corner = smoothCornerPath(100, 40, 28);
  const chart = chartGeometry([1, 5, 3], { width: 90, height: 50 });
  for (const path of [corner, chart.line, chart.hatch]) {
    const numbers = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every((n) => n >= 0 && n <= 100)).toBe(true);
  }
  expect(chartGeometry([4], { width: 90, height: 50 })).toEqual({ line: '', hatch: '' });
  expect(chartGeometry([0, 0], { width: 90, height: 50 }).line).not.toContain('NaN');
});

test('rupee and Hindi use the fallback font', () => {
  expect(splitByFont('₹4,200 फिट')).toEqual([
    { text: '₹', fallback: true },
    { text: '4,200 ', fallback: false },
    { text: 'फिट', fallback: true },
  ]);
  expect(splitByFont('')).toEqual([]);
});
