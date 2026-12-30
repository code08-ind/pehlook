import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  chartGeometry,
  color,
  gradient,
  smoothCornerPath,
  splitByFont,
  tokensCss,
} from './index.js';
import { Button, LineAreaChart } from './web/index.js';

test('every colour is in the design document', () => {
  const doc = readFileSync(
    new URL('../../../docs/08-UI-UX-Design.md', import.meta.url),
    'utf8',
  ).toUpperCase();
  const used = [
    ...Object.values(color).flatMap((group) => Object.values(group)),
    ...Object.values(gradient).flatMap(({ stops }) => stops.map(([value]) => value)),
  ];
  assert.deepEqual(
    used.filter((value) => !doc.includes(value)),
    [],
  );
});

test('writes tokens as CSS variables', () => {
  const css = tokensCss();
  assert.match(css, /--glass-panel-warm: #FAF7F8;/);
  assert.match(css, /--grad-pink: linear-gradient\(135deg, #FFEDF3 0%, #FFC0D5 100%\);/);
});

test('shapes stay inside their box and contain real numbers', () => {
  const corner = smoothCornerPath(100, 40, 28);
  const chart = chartGeometry([1, 5, 3], { width: 90, height: 50 });
  for (const path of [corner, chart.line, chart.hatch]) {
    const numbers = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
    assert.ok(numbers.length > 0);
    assert.ok(
      numbers.every((n) => Number.isFinite(n) && n >= 0 && n <= 100),
      path,
    );
  }
  assert.deepEqual(chartGeometry([4], { width: 90, height: 50 }), { line: '', hatch: '' });
  assert.ok(!chartGeometry([0, 0], { width: 90, height: 50 }).line.includes('NaN'));
});

test('rupee and Hindi use the fallback font', () => {
  assert.deepEqual(splitByFont('₹4,200 फिट'), [
    { text: '₹', fallback: true },
    { text: '4,200 ', fallback: false },
    { text: 'फिट', fallback: true },
  ]);
  assert.deepEqual(splitByFont(''), []);
});

test('web parts render accessibly', () => {
  assert.equal(
    renderToStaticMarkup(createElement(Button, { disabled: true }, 'Save')),
    '<button type="button" disabled="" class="ph-button ph-button-black">Save</button>',
  );
  const chart = renderToStaticMarkup(
    createElement(LineAreaChart, {
      label: 'Cost',
      points: [
        { label: 'Jan', value: 1 },
        { label: 'Feb', value: 2 },
      ],
    }),
  );
  assert.match(chart, /<table/);
  assert.match(chart, /<th scope="row">Feb<\/th><td>2<\/td>/);
});
