import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';
import {
  icons,
  logo,
  SOLID_ICONS,
  trustLook,
  type GradientName,
  type IconName,
  type Meaning,
} from '@pehlook/tokens';

export * from './chart';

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

export function Icon({
  name,
  side = 24,
  solid = SOLID_ICONS.includes(name),
}: {
  name: IconName;
  side?: number;
  solid?: boolean;
}) {
  return (
    <svg
      width={side}
      height={side}
      viewBox="0 0 24 24"
      aria-hidden
      className={join('ph-icon', solid && 'ph-icon-solid')}
    >
      <path d={icons[name]} />
    </svg>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
  selected?: boolean;
  /** The red alert dot. Say what is new in `label` too. */
  dot?: boolean;
  /** 40 instead of 60, for cards. */
  small?: boolean;
}

export function IconButton({
  icon,
  label,
  selected,
  dot,
  small,
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={label}
      aria-pressed={selected}
      className={join(
        'ph-icon-button',
        small && 'ph-icon-button-small',
        selected && 'ph-selected',
        className,
      )}
    >
      <Icon name={icon} side={small ? 20 : 24} />
      {dot && <span className="ph-dot" />}
    </button>
  );
}

/** One page in the top navigation, with words, or in the left rail, with a picture only. */
export function NavLink({
  icon,
  label,
  current,
  className,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  label: string;
  icon?: IconName;
  current?: boolean;
}) {
  return (
    <a
      {...rest}
      aria-label={icon && label}
      aria-current={current ? 'page' : undefined}
      className={join(
        icon ? 'ph-icon-button' : 'ph-button ph-nav-link',
        current && 'ph-selected',
        className,
      )}
    >
      {icon ? <Icon name={icon} solid={current && icon === 'home'} /> : label}
    </a>
  );
}

/** The top navigation (across) or the left rail (down). */
export function Nav({
  label,
  direction = 'across',
  children,
}: {
  label: string;
  direction?: 'across' | 'down';
  children: ReactNode;
}) {
  return (
    <nav aria-label={label} className={`ph-group ph-group-${direction}`}>
      {children}
    </nav>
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

/** Title and quiet line at the top of a card, with its control at the right. */
export function CardHeader({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="ph-card-header">
      <div>
        <h2 className="ph-title">{title}</h2>
        {text && <p className="ph-quiet">{text}</p>}
      </div>
      {children}
    </div>
  );
}

/** Offers, items to compare and shop items. */
export function GradientCard({
  tone,
  title,
  text,
  date,
  alert,
  action,
}: {
  tone: Extract<GradientName, 'pink' | 'peri' | 'coral' | 'orchid'>;
  title: string;
  text?: string;
  date?: string;
  /** The bell at the top right: an `IconButton`. */
  alert?: ReactNode;
  /** The black button at the bottom right. */
  action?: ReactNode;
}) {
  return (
    <Card tone={tone} className="ph-gradient-card">
      <div className="ph-card-header">
        <div>
          <h3 className="ph-title ph-card-title">{title}</h3>
          {text && <p>{text}</p>}
        </div>
        {alert}
      </div>
      {(date || action) && (
        <div className="ph-card-footer">
          {date && (
            <span className="ph-date">
              <Icon name="calendar" side={20} />
              {date}
            </span>
          )}
          {action}
        </div>
      )}
    </Card>
  );
}

/** The white panel inside a card, for progress bars and tables. */
export function CardPanel({ children }: { children: ReactNode }) {
  return <div className="ph-card-panel">{children}</div>;
}

const percent = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 100);

/** `share` runs from 0 to 1. `value` is how a person reads it, such as "65 of 100". */
export function ThickProgress({
  label,
  value,
  share,
  tone = 'peri',
}: {
  label: string;
  value: string;
  share: number;
  tone?: 'peri' | 'pink';
}) {
  return (
    <div className="ph-progress">
      <div className="ph-progress-words" aria-hidden>
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent(share)}
        aria-valuetext={value}
        className={`ph-track ph-track-${tone}`}
      >
        <div style={{ width: `${percent(share)}%` }} />
      </div>
    </div>
  );
}

/** Vote results and top items. The picture is decoration, because the name is beside it. */
export function PersonRow({
  name,
  figure,
  share,
  photo,
  fallback = 'person',
}: {
  name: string;
  figure: string;
  share: number;
  photo?: string;
  fallback?: IconName;
}) {
  return (
    <div className="ph-person">
      <span className="ph-photo">
        {photo ? <img src={photo} alt="" loading="lazy" /> : <Icon name={fallback} />}
      </span>
      <div className="ph-person-bar">
        <span>{name}</span>
        <div className="ph-thin-track" aria-hidden>
          <div style={{ width: `${percent(share)}%` }} />
        </div>
      </div>
      <span className="ph-number">{figure}</span>
    </div>
  );
}

/** The browser draws the list, so it works with every keyboard, phone and screen reader. */
export function DropDown({
  label,
  options,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <span className="ph-select">
      <select {...rest} aria-label={label}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon name="down" side={20} />
    </span>
  );
}

/** The field from the chat design. Its label is always there for screen readers. */
export function TextField({
  label,
  action,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  /** A separate button beside it, such as Send. */
  action?: ReactNode;
}) {
  return (
    <div className="ph-field-row">
      <input {...rest} aria-label={label} className="ph-field" />
      {action}
    </div>
  );
}

const tileClass = { tilePeri: 'ph-tile-peri', tilePink: 'ph-tile-pink', white: 'ph-tile-white' };

/** The word is always there, so the meaning never depends on colour. */
export function TrustLabel({ meaning, children }: { meaning: Meaning; children: string }) {
  const { icon, tile } = trustLook[meaning];
  return (
    <span className="ph-trust">
      <span className={`ph-tile ${tileClass[tile]}`}>
        <Icon name={icon} side={17} />
      </span>
      {children}
    </span>
  );
}

/** Pink tile and ink text. */
export function ErrorNote({ children }: { children: string }) {
  return (
    <div role="alert" className="ph-trust">
      <span className="ph-tile ph-tile-large ph-tile-pink">
        <Icon name="close" />
      </span>
      {children}
    </div>
  );
}

/** Stands in for a part that is still loading. */
export function Skeleton({ height }: { height: number }) {
  return <div aria-hidden className="ph-skeleton" style={{ height }} />;
}
