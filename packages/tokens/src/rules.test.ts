import { expect, test } from 'vitest';
import { chartGeometry, icons, moveRange, trustLook, type ChartRange } from './index';

// docs/08-UI-UX-Design.md section 12.
test('every trust label and answer has the icon and tile in the design', () => {
  expect(trustLook).toEqual({
    measured: { icon: 'ruler', tile: 'tilePeri' },
    confirmed: { icon: 'check', tile: 'tilePeri' },
    estimated: { icon: 'wave', tile: 'white' },
    unknown: { icon: 'dash', tile: 'white' },
    yes: { icon: 'check', tile: 'tilePeri' },
    unsure: { icon: 'question', tile: 'white' },
    no: { icon: 'close', tile: 'tilePink' },
  });
  // The three answers differ by shape, not only by colour.
  const shapes = [trustLook.yes, trustLook.unsure, trustLook.no].map(({ icon }) => icons[icon]);
  expect(new Set(shapes).size).toBe(3);
});

/** The same numbers every run, so a failure can be repeated. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}

test('thousands of drags leave the chart range inside the chart and open', () => {
  const next = random(7);
  for (let run = 0; run < 5000; run += 1) {
    const last = 1 + next(12);
    const from = next(last);
    const range: ChartRange = [from, from + 1 + next(last - from)];
    const part = (['from', 'to', 'all'] as const)[next(3)]!;
    const steps = next(41) - 20;
    const [a, b] = moveRange(range, part, steps, last);
    const where = `${range.join('-')} ${part} ${steps} of ${last}`;
    expect(a >= 0 && b <= last && a < b, where).toBe(true);
    if (part === 'all') expect(b - a, where).toBe(range[1] - range[0]);
    if (part === 'from') expect(b, where).toBe(range[1]);
    if (part === 'to') expect(a, where).toBe(range[0]);
  }
});

test('thousands of charts stay inside their box, with points from left to right', () => {
  const next = random(11);
  for (let run = 0; run < 500; run += 1) {
    const values = Array.from({ length: 2 + next(12) }, () => next(100_000));
    const width = 100 + next(900);
    const height = 50 + next(300);
    const { points } = chartGeometry(values, { width, height });
    expect(points).toHaveLength(values.length);
    for (const [i, { x, y }] of points.entries()) {
      expect(x >= 0 && x <= width && y >= 0 && y <= height).toBe(true);
      if (i > 0) expect(x).toBeGreaterThan(points[i - 1]!.x);
    }
  }
});
