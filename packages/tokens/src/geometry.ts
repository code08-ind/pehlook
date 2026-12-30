/** Shapes shared by the phone and web components. All return SVG path data. */

const round = (n: number) => Math.round(n * 100) / 100;

/** A smooth "squircle" corner, instead of a plain circle arc. */
export function smoothCornerPath(width: number, height: number, radius: number): string {
  const r = Math.min(radius, width / 2, height / 2);
  const start = Math.min(r * 1.28, width / 2, height / 2);
  // Passes through the same corner point as a circle of this radius.
  const pull = ((1 - Math.SQRT1_2) * 8 * r - start) / 3;
  const [w, h, s, p] = [width, height, start, Math.max(0, pull)].map(round) as [
    number,
    number,
    number,
    number,
  ];
  return [
    `M${s} 0`,
    `H${round(w - s)}`,
    `C${round(w - p)} 0 ${w} ${p} ${w} ${s}`,
    `V${round(h - s)}`,
    `C${w} ${round(h - p)} ${round(w - p)} ${h} ${round(w - s)} ${h}`,
    `H${s}`,
    `C${p} ${h} 0 ${round(h - p)} 0 ${round(h - s)}`,
    `V${s}`,
    `C0 ${p} ${p} 0 ${s} 0`,
    'Z',
  ].join(' ');
}

export interface ChartGeometry {
  /** The curved line on top. */
  line: string;
  /** Thin vertical lines below it, instead of a solid fill. */
  hatch: string;
  /** Where each value sits, for the point, the callout and the month names. */
  points: { x: number; y: number }[];
}

/** Scales values from zero to `max` into a chart of the given size. */
export function chartGeometry(
  values: readonly number[],
  {
    width,
    height,
    max = Math.max(...values),
    gap = 8,
  }: { width: number; height: number; max?: number; gap?: number },
): ChartGeometry {
  if (values.length < 2 || width <= 0 || height <= 0) return { line: '', hatch: '', points: [] };
  const step = width / (values.length - 1);
  const y = (value: number) => height - (max > 0 ? Math.max(0, value) / max : 0) * (height - 2) - 1;
  const at = (index: number) => y(values[Math.min(index, values.length - 1)] ?? 0);

  let line = `M0 ${round(at(0))}`;
  for (let i = 1; i < values.length; i++) {
    const middle = round((i - 0.5) * step);
    line += ` C${middle} ${round(at(i - 1))} ${middle} ${round(at(i))} ${round(i * step)} ${round(at(i))}`;
  }

  let hatch = '';
  for (let x = 0; x <= width; x += gap) {
    const index = Math.min(Math.floor(x / step), values.length - 2);
    // The same curve as above: x is symmetric around the middle, so solve it for this x.
    const t = curveTime(x / step - index);
    const ease = t * t * (3 - 2 * t);
    hatch += `M${round(x)} ${round(at(index) + (at(index + 1) - at(index)) * ease)}V${height}`;
  }
  const points = values.map((value, index) => ({ x: round(index * step), y: round(y(value)) }));
  return { line, hatch, points };
}

export type ChartRange = readonly [from: number, to: number];

/** Moves one end of a selected range, or all of it, keeping it inside 0 to `last` and at least 1 long. */
export function moveRange(
  [from, to]: ChartRange,
  part: 'from' | 'to' | 'all',
  steps: number,
  last: number,
): ChartRange {
  const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  if (part === 'from') return [clamp(from + steps, 0, to - 1), to];
  if (part === 'to') return [from, clamp(to + steps, from + 1, last)];
  const moved = clamp(steps, -from, last - to);
  return [from + moved, to + moved];
}

/** Finds t where the curve with control points 0, 0.5, 0.5, 1 reaches x. */
function curveTime(x: number): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const t = (low + high) / 2;
    const reached = 1.5 * t * (1 - t) + t * t * t;
    if (reached < x) low = t;
    else high = t;
  }
  return (low + high) / 2;
}

/** ₹ and Hindi are missing from Urbanist, so those runs use Poppins. */
export function splitByFont(text: string): { text: string; fallback: boolean }[] {
  return text
    .split(/((?:₹|[\u0900-\u097F]|\u200C|\u200D)+)/)
    .map((part, index) => ({ text: part, fallback: index % 2 === 1 }))
    .filter((part) => part.text !== '');
}

/** The approved mark, a P whose bowl is an open eye. Traced from the Stitch logo on a 48 x 48 grid. */
export const logo = {
  size: 48,
  letter: 'M9.9 41.85V6.15H25.6a12.28 12.28 0 0 1 0 24.56H9.9',
  stroke: 6.5,
  pupil: { x: 23.1, y: 18.4, r: 5.6 },
  light: { x: 25.1, y: 16.1, r: 1.9 },
} as const;
