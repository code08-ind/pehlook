import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Button, LineAreaChart, NavLink, ThickProgress, TrustLabel } from '.';

test('parts render accessibly', () => {
  expect(renderToStaticMarkup(<Button disabled>{'Save'}</Button>)).toBe(
    '<button type="button" disabled="" class="ph-button ph-button-black">Save</button>',
  );
  const points = [
    { label: 'Jan', value: 1, text: '₹1' },
    { label: 'Feb', value: 2, text: '₹2' },
  ];
  const chart = renderToStaticMarkup(<LineAreaChart label="Cost" points={points} />);
  expect(chart).toContain('<th scope="row">Feb</th><td>₹2</td>');
});

test('state and meaning are never carried by colour alone', () => {
  const html = renderToStaticMarkup(
    <>
      <NavLink href="/items" icon="folder" label="Items" current />
      <TrustLabel meaning="unsure">{'Not sure'}</TrustLabel>
      <ThickProgress label="Used" value="All" share={7} />
    </>,
  );
  expect(html).toContain('aria-label="Items" aria-current="page"');
  expect(html).toContain('Not sure');
  // More than the whole is still drawn as the whole.
  expect(html).toContain('aria-valuenow="100"');
});
