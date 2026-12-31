// The website's parts in their states (UI/UX section 9.5). The page showing them all is not
// published, so the journey tests can't open it. These draw the same parts without a browser.
import { messages } from '@pehlook/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import type { ChartRange } from '@pehlook/tokens';
import { Dashboard } from '../design/Dashboard';
import { Gallery } from '../design/Gallery';
import { ErrorNote, IconButton, LineAreaChart, RangeSlider, Skeleton, ThickProgress } from '.';

const draw = renderToStaticMarkup;

test('loading is hidden from screen readers and an error is announced', () => {
  expect(draw(<Skeleton height={120} />)).toBe(
    '<div aria-hidden="true" class="ph-skeleton" style="height:120px"></div>',
  );
  const error = draw(<ErrorNote>{messages.hi['service.down']}</ErrorNote>);
  expect(error).toContain('role="alert"');
  expect(error).toContain(messages.hi['service.down']);
  expect(error).toContain('ph-tile-pink');
});

test('an icon button has a name, and says when it is chosen or switched off', () => {
  const on = draw(<IconButton icon="bell" label="Alerts" selected />);
  expect(on).toContain('aria-label="Alerts"');
  expect(on).toContain('aria-pressed="true"');
  const off = draw(<IconButton icon="bell" label="Alerts" disabled />);
  expect(off).toContain('disabled=""');
  expect(off).not.toContain('aria-pressed');
});

test('progress never shows less than nothing', () => {
  const html = draw(<ThickProgress label="Used" value="None" share={-1} />);
  expect(html).toContain('aria-valuenow="0"');
  expect(html).toContain('width:0%');
});

test('the chart table reads out both lines', () => {
  const html = draw(
    <LineAreaChart
      label="Cost"
      points={[
        { label: 'Jan', value: 1, text: '₹1', second: { value: 2, text: '₹2' } },
        { label: 'Feb', value: 3, text: '₹3', second: { value: 4, text: '₹4' } },
      ]}
    />,
  );
  expect(html).toContain('<caption>Cost</caption>');
  expect(html).toContain('<th scope="row">Feb</th><td>₹3</td><td>₹4</td>');
});

test('the answer above the chart moves left by the same share of its width as it sits', () => {
  const points = ['Jan', 'Feb', 'Mar'].map((label, i) => ({ label, value: i, text: `${i}` }));
  const places = [0, 1, 2].map((index) => {
    const html = draw(
      <LineAreaChart
        label="Cost"
        points={points}
        callout={{ index, figure: '+24%', text: 'This week' }}
      />,
    );
    // e2e/tests/site/service.spec.ts measures this markup with the shipped style sheet.
    const found = html.match(
      /class="ph-callout-row" style="padding-left:([\d.]+)%"><div class="ph-callout" style="transform:translateX\(-([\d.]+)%\)"><strong>\+24%<\/strong>This week</,
    );
    expect(found).not.toBeNull();
    expect(found![2]).toBe(found![1]);
    return Number(found![1]);
  });
  expect(places[0]).toBeGreaterThanOrEqual(0);
  expect(places[1]).toBeGreaterThan(places[0]!);
  expect(places[2]).toBeGreaterThan(places[1]!);
  expect(places[2]).toBeLessThanOrEqual(100);
});

/** Draws the slider and hands back what it does on a key. */
function keys(value: ChartRange) {
  const onChange = vi.fn();
  let press: (key: string, shiftKey: boolean) => boolean = () => false;
  function Probe() {
    const slider = RangeSlider({
      label: 'Time',
      labels: ['Jan', 'Feb', 'Mar', 'Apr'],
      value,
      onChange,
    });
    press = (key, shiftKey) => {
      let stopped = false;
      slider.props.onKeyDown({ key, shiftKey, preventDefault: () => (stopped = true) });
      return stopped;
    };
    return slider;
  }
  return {
    html: draw(<Probe />),
    press: (key: string, shift = false) => press(key, shift),
    onChange,
  };
}

test('arrow keys move the range, with Shift they move its end, and other keys are left alone', () => {
  const { html, press, onChange } = keys([1, 2]);
  expect(html).toContain('tabindex="0"');
  expect(html).toContain('aria-valuetext="Feb – Mar"');
  expect(press('ArrowRight')).toBe(true);
  expect(onChange).toHaveBeenLastCalledWith([2, 3]);
  press('ArrowDown');
  expect(onChange).toHaveBeenLastCalledWith([0, 1]);
  press('ArrowUp', true);
  expect(onChange).toHaveBeenLastCalledWith([1, 3]);
  press('Home');
  expect(onChange).toHaveBeenLastCalledWith([0, 1]);
  expect(press('End')).toBe(true);
  expect(onChange.mock.lastCall?.[0][0]).toBeGreaterThan(1);
  onChange.mockClear();
  expect(press('Tab')).toBe(false);
  expect(onChange).not.toHaveBeenCalled();
});

const named = (html: string) =>
  [...html.matchAll(/<(button|select|input)\b([^>]*)>([\s\S]*?)(?=<\/\1>|$)/g)].filter(
    ([, , attributes, inside]) =>
      !/aria-label="[^"]+"/.test(attributes!) && !inside!.replace(/<[^>]*>/g, '').trim(),
  );

test.each([
  ['gallery', Gallery],
  ['dashboard', Dashboard],
])('every control on the %s page has a name', (_name, Page) => {
  const html = draw(<Page />);
  expect(html).toContain('<button');
  expect(named(html).map(([whole]) => whole)).toEqual([]);
});

test('the gallery shows the switched off, loading and error states, in words', () => {
  const html = draw(<Gallery />);
  expect(html).toContain('disabled=""');
  expect(html).toContain('ph-skeleton');
  expect(html).toContain('role="alert"');
  for (const key of ['trust.measured', 'trust.estimated', 'trust.unknown'] as const) {
    expect(html).toContain(messages.en[key]);
  }
});
