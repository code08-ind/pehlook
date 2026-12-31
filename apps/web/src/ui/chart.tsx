'use client';

import { chartGeometry, moveRange, type ChartRange } from '@pehlook/tokens';
import { useId, useRef } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
  /** The value as a person reads it, such as "₹400". */
  text: string;
  /** A second line, on the same scale. */
  second?: { value: number; text: string };
}

/** The line chart from R4, with a table for screen readers. */
export function LineAreaChart({
  points,
  label,
  range,
  callout,
  width = 860,
  height = 220,
}: {
  points: readonly ChartPoint[];
  label: string;
  range?: ChartRange;
  /** The pink answer above one point. */
  callout?: { index: number; figure: string; text: string };
  width?: number;
  height?: number;
}) {
  const id = useId();
  const shape = {
    width,
    height,
    max: Math.max(...points.flatMap((point) => [point.value, point.second?.value ?? 0]), 0),
  };
  const main = chartGeometry(
    points.map(({ value }) => value),
    shape,
  );
  const second = points.every((point) => point.second)
    ? chartGeometry(
        points.map((point) => point.second?.value ?? 0),
        shape,
      )
    : undefined;
  const mark = callout && main.points[callout.index];
  const from = main.points[range?.[0] ?? -1]?.x ?? 0;
  const to = main.points[range?.[1] ?? -1]?.x ?? 0;
  const place = ((mark?.x ?? 0) / width) * 100;
  const lines = (
    <>
      <path d={main.hatch} className="ph-chart-hatch" />
      <path d={main.line} className="ph-chart-line" />
    </>
  );
  return (
    <figure className="ph-chart">
      {callout && (
        // Moves left by the same share of its own width, so it never leaves the card.
        <div className="ph-callout-row" style={{ paddingLeft: `${place}%` }}>
          <div className="ph-callout" style={{ transform: `translateX(-${place}%)` }}>
            <strong>{callout.figure}</strong>
            {callout.text}
          </div>
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden>
        <defs>
          <clipPath id={`${id}in`}>
            <rect x={from} y={-4} width={Math.max(0, to - from)} height={height + 8} />
          </clipPath>
          <clipPath id={`${id}out`}>
            <rect x={-4} y={-4} width={from + 4} height={height + 8} />
            <rect x={to} y={-4} width={Math.max(0, width - to) + 4} height={height + 8} />
          </clipPath>
        </defs>
        <g clipPath={range && `url(#${id}out)`}>{lines}</g>
        {range && (
          <g clipPath={`url(#${id}in)`} className="ph-chart-chosen">
            {lines}
          </g>
        )}
        {second && <path d={second.line} className="ph-chart-line ph-chart-second" />}
        {mark && <circle cx={mark.x} cy={mark.y} r={5} />}
      </svg>
      <table className="ph-hidden">
        <caption>{label}</caption>
        <tbody>
          {points.map((point) => (
            <tr key={point.label}>
              <th scope="row">{point.label}</th>
              <td>{point.text}</td>
              {point.second && <td>{point.second.text}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Month names. The chart's table already reads them out. */
export function ChartAxis({ labels }: { labels: readonly string[] }) {
  return (
    <div className="ph-axis" aria-hidden>
      {labels.map((label) => (
        <span key={label}>{label}</span>
      ))}
    </div>
  );
}

export function ChartLegend({
  items,
}: {
  items: readonly { label: string; tone: 'peri' | 'coral' | 'pink' }[];
}) {
  return (
    <ul className="ph-legend">
      {items.map(({ label, tone }) => (
        <li key={label} style={{ ['--swatch' as string]: `var(--chart-${tone})` }}>
          {label}
        </li>
      ))}
    </ul>
  );
}

/** Drag an end to change the range, or the middle to move it. Arrow keys move it; with Shift they move its end. */
export function RangeSlider({
  labels,
  value,
  onChange,
  label,
}: {
  labels: readonly string[];
  value: ChartRange;
  onChange: (value: ChartRange) => void;
  label: string;
}) {
  const drag = useRef<{ x: number; start: ChartRange; part: 'from' | 'to' | 'all' }>(null);
  const last = labels.length - 1;
  const [from, to] = value;
  const share = (index: number) => (last > 0 ? (index / last) * 100 : 0);
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={from}
      aria-valuetext={`${labels[from] ?? ''} – ${labels[to] ?? ''}`}
      className="ph-range"
      onKeyDown={(event) => {
        const steps = {
          ArrowRight: 1,
          ArrowUp: 1,
          ArrowLeft: -1,
          ArrowDown: -1,
          Home: -last,
          End: last,
        }[event.key];
        if (!steps) return;
        event.preventDefault();
        onChange(moveRange(value, event.shiftKey ? 'to' : 'all', steps, last));
      }}
      onPointerDown={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const step = box.width / last;
        const at = event.clientX - box.left;
        const near = Math.min(24, ((to - from) * step) / 3);
        const part = at < from * step + near ? 'from' : at > to * step - near ? 'to' : 'all';
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, start: value, part };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const { x, start, part } = drag.current;
        const step = event.currentTarget.getBoundingClientRect().width / last;
        const next = moveRange(start, part, Math.round((event.clientX - x) / step), last);
        if (next[0] !== from || next[1] !== to) onChange(next);
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <span style={{ left: `${share(from)}%`, width: `${share(to) - share(from)}%` }} />
    </div>
  );
}
