import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Button, LineAreaChart } from '.';

test('parts render accessibly', () => {
  expect(renderToStaticMarkup(<Button disabled>{'Save'}</Button>)).toBe(
    '<button type="button" disabled="" class="ph-button ph-button-black">Save</button>',
  );
  const points = [
    { label: 'Jan', value: 1 },
    { label: 'Feb', value: 2 },
  ];
  const chart = renderToStaticMarkup(<LineAreaChart label="Cost" points={points} />);
  expect(chart).toContain('<th scope="row">Feb</th><td>2</td>');
});
