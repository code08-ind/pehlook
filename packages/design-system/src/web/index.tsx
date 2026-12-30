import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { chartGeometry, logo } from '../geometry.js';
import type { GradientName } from '../tokens.js';

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

export function Logo({ size = 48, label }: { size?: number; label?: string }) {
  const { letter, stroke, pupil, light } = logo;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${logo.size} ${logo.size}`}
      className="ph-logo"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <path d={letter} strokeWidth={stroke} className="ph-logo-line" />
      <circle cx={pupil.x} cy={pupil.y} r={pupil.r} className="ph-logo-ink" />
      <circle cx={light.x} cy={light.y} r={light.r} className="ph-logo-light" />
    </svg>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'black' | 'white' | 'pink';
}

export function Button({ tone = 'black', className, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={join('ph-button', `ph-button-${tone}`, className)} />
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  selected?: boolean;
}

export function IconButton({ label, selected, className, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={label}
      aria-pressed={selected}
      className={join('ph-icon-button', selected && 'ph-selected', className)}
    />
  );
}

/** Buttons that sit together are always separate, with one shared gap. */
export function ButtonGroup({
  direction = 'across',
  label,
  children,
}: {
  direction?: 'across' | 'down';
  label: string;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className={`ph-group ph-group-${direction}`}>
      {children}
    </div>
  );
}

export function Card({
  tone,
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { tone?: GradientName }) {
  return (
    <div
      {...rest}
      className={join('ph-card', className)}
      style={{
        ...(tone && {
          background: `var(--grad-${tone.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`)})`,
        }),
        ...rest.style,
      }}
    />
  );
}

export function LineAreaChart({
  points,
  label,
  width = 640,
  height = 200,
}: {
  points: readonly { label: string; value: number }[];
  label: string;
  width?: number;
  height?: number;
}) {
  const { line, hatch } = chartGeometry(
    points.map(({ value }) => value),
    { width, height },
  );
  return (
    <figure className="ph-chart">
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden>
        <path d={hatch} className="ph-chart-hatch" />
        <path d={line} className="ph-chart-line" />
      </svg>
      <table className="ph-hidden">
        <caption>{label}</caption>
        <tbody>
          {points.map((point) => (
            <tr key={point.label}>
              <th scope="row">{point.label}</th>
              <td>{point.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
