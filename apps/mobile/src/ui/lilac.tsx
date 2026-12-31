import { color, frost, radius, size, space } from '@pehlook/tokens';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Circle, Svg } from 'react-native-svg';
import { t } from '../lib/text';
import { Frost, Icon, Photo, Press, Text, useHighContrast, type IconName } from './base';

/** The Lilac set, copied from R1. See docs/08-UI-UX-Design.md section 9.1. */

const PILL = radius.lilac.button;

interface Action {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** 56 white circle: back, share, more, add. */
export function RoundButton({
  icon,
  label,
  onPress,
  disabled,
  outline,
}: Action & { outline?: boolean }) {
  return (
    <Press
      aria-label={label}
      corner={PILL}
      disabled={disabled}
      onPress={onPress}
      style={[styles.round, outline && styles.outline]}
    >
      <Icon name={icon} ink={color.lilac.ink} />
    </Press>
  );
}

/** 40 circle inside a card: a thin outline, solid black, or white for the filter button. */
export function SmallButton({
  icon,
  label,
  onPress,
  disabled,
  look = 'outline',
}: Action & { look?: 'outline' | 'black' | 'white' }) {
  return (
    <Press
      aria-label={label}
      corner={PILL}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={[
        styles.small,
        look === 'outline' && styles.outline,
        look === 'black' && { backgroundColor: color.lilac.ink },
        look === 'white' && { backgroundColor: color.lilac.white },
      ]}
    >
      <Icon name={icon} side={20} ink={look === 'black' ? color.lilac.onInk : color.lilac.ink} />
    </Press>
  );
}

export function ProfilePhoto({ source, label }: { source?: ImageSourcePropType; label?: string }) {
  return <Photo source={source} label={label} side={size.button} corner={PILL} />;
}

/** `removeLabel` says what a tap does, such as "Remove the Sofas filter". */
export function FilterChip({
  children,
  removeLabel,
  onRemove,
}: {
  children: string;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <Press
      aria-label={removeLabel}
      corner={PILL}
      hitSlop={4}
      onPress={onRemove}
      style={styles.chip}
    >
      <Text variant="body" theme="lilac">
        {children}
      </Text>
      <Icon name="close" side={12} ink={color.lilac.label} />
    </Press>
  );
}

export interface Figure {
  label: string;
  value: string;
}

/** The first figure sits top left and the second sits lower, with thin lines between. */
export function StaggeredFigures({
  first,
  second,
  time,
  large = true,
  divider = color.lilac.divider,
}: {
  first: Figure;
  second?: Figure;
  time?: string;
  large?: boolean;
  divider?: string;
}) {
  const ink = useLabelInk();
  const figure = ({ label, value }: Figure) => (
    <View accessible>
      <Text variant="label" theme="lilac" quiet ink={ink}>
        {label}
      </Text>
      <Text variant={large ? 'number' : 'figure'} theme="lilac">
        {value}
      </Text>
    </View>
  );
  return (
    <View style={styles.figures}>
      <View style={[styles.firstFigure, !large && { paddingLeft: 17, paddingTop: 17 }]}>
        {figure(first)}
        {time && (
          <View accessible style={styles.time}>
            <Icon name="clock" side={18} ink={color.lilac.quietOnCard} />
            <Text variant="label" theme="lilac" quiet ink={color.lilac.quietOnCard}>
              {time}
            </Text>
          </View>
        )}
      </View>
      {second && (
        <>
          <View style={[styles.line, { height: 66, backgroundColor: divider }]} />
          <View style={[styles.secondFigure, !large && { paddingTop: 66, paddingLeft: 20 }]}>
            {figure(second)}
          </View>
          <View style={[styles.line, { height: 124, backgroundColor: divider }]} />
        </>
      )}
    </View>
  );
}

const useLabelInk = () => (useHighContrast() ? color.lilac.ink : color.lilac.label);

interface CardHead {
  title: string;
  text?: string;
  more?: { label: string; onPress: () => void };
}

function CardTop({ title, text, more, large }: CardHead & { large?: boolean }) {
  return (
    <View style={[styles.cardTop, large ? styles.largeTop : { paddingLeft: 17 }]}>
      <View style={[styles.fill, { gap: 6 }]}>
        <Text variant={large ? 'title' : 'heading'} theme="lilac" role="heading" level={2}>
          {title}
        </Text>
        {text && (
          <Text
            variant={large ? 'body' : 'label'}
            theme="lilac"
            quiet
            ink={color.lilac.quietOnCard}
            numberOfLines={2}
          >
            {text}
          </Text>
        )}
      </View>
      {more && (
        <View style={large ? styles.moreLarge : styles.more}>
          <SmallButton icon="more" label={more.label} onPress={more.onPress} />
        </View>
      )}
    </View>
  );
}

/** Shrinks a picture to the space that is left, or leaves it out, so it never covers the figures. */
function FitPicture({ children }: { children?: ReactNode }) {
  const [space, setSpace] = useState(0);
  const [side, setSide] = useState(0);
  const scale = side > 0 ? Math.min(1, space / side) : 1;
  return (
    <View style={styles.picture} onLayout={({ nativeEvent }) => setSpace(nativeEvent.layout.width)}>
      <View
        onLayout={({ nativeEvent }) => setSide(nativeEvent.layout.width)}
        style={[
          styles.fitted,
          { transform: [{ scale }], opacity: side > 0 && scale >= 0.4 ? 1 : 0 },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/** The latest product, space or list. The picture has its own space beside the arrow button. */
export function FeatureCard({
  first,
  second,
  time,
  picture,
  open,
  ...head
}: CardHead & {
  first: Figure;
  second?: Figure;
  time?: string;
  picture?: ReactNode;
  open: { label: string; onPress: () => void };
}) {
  return (
    <View style={[styles.featureCard, { backgroundColor: color.lilac.main }]}>
      <CardTop {...head} large />
      <View style={[styles.inner, styles.featureInner]}>
        <StaggeredFigures first={first} second={second} time={time} />
        <FitPicture>{picture}</FitPicture>
        <View style={styles.openButton}>
          <SmallButton look="black" icon="arrowUpRight" {...open} />
        </View>
      </View>
    </View>
  );
}

const rowTone = {
  lilac: { row: color.lilac.light, circle: color.lilac.main },
  rose: { row: color.rose.row, circle: color.rose.main },
  mint: { row: color.mint.row, circle: color.mint.main },
} as const;

/** A 64 high pill: recent items, spaces, lists, and checks with a value at the right. */
export function Row({
  title,
  text,
  value,
  tone = 'lilac',
  icon,
  picture,
  onPress,
}: {
  title: string;
  text?: string;
  value?: string;
  tone?: keyof typeof rowTone;
  icon: IconName;
  /** A small product picture, in place of the icon. */
  picture?: ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={[styles.rowCircle, { backgroundColor: rowTone[tone].circle }]}>
        {picture ?? <Icon name={icon} ink={color.lilac.ink} />}
      </View>
      <View style={[styles.fill, { gap: 2 }]}>
        <Text variant="row" theme="lilac" numberOfLines={1}>
          {title}
        </Text>
        {text && (
          <Text variant="label" theme="lilac" quiet ink={color.lilac.quietOnCard} numberOfLines={1}>
            {text}
          </Text>
        )}
      </View>
      {value && (
        <Text variant="row" theme="lilac">
          {value}
        </Text>
      )}
    </>
  );
  const style = [styles.row, { backgroundColor: rowTone[tone].row }];
  return onPress ? (
    <Press corner={PILL} onPress={onPress} style={style}>
      {content}
    </Press>
  ) : (
    <View accessible style={style}>
      {content}
    </View>
  );
}

/** The `lilac.500` panel behind detail rows. */
export function RowPanel({ children }: { children: ReactNode }) {
  return <View style={styles.rowPanel}>{children}</View>;
}

export type MainPage = 'home' | 'scan' | 'menu';
const pages = [
  { page: 'home', icon: 'page', label: 'nav.home' },
  { page: 'scan', icon: 'scan', label: 'nav.scan' },
  { page: 'menu', icon: 'menu', label: 'nav.menu' },
] as const;

/** Always three items. The page must keep 16 clear above it. */
export function BottomBar({
  selected,
  onSelect,
}: {
  selected: MainPage;
  onSelect: (page: MainPage) => void;
}) {
  return (
    <View role="tablist" aria-label={t('nav.label')} style={styles.bottomBar}>
      {pages.map(({ page, icon, label }) => {
        const active = page === selected;
        return (
          <Press
            key={page}
            role="tab"
            aria-label={t(label)}
            aria-selected={active}
            corner={PILL}
            onPress={() => onSelect(page)}
            style={[styles.barButton, active && styles.barSelected]}
          >
            {!active && <Frost corner={PILL} strength={frost.bar} />}
            <Icon name={icon} ink={active ? color.lilac.onInk : color.lilac.ink} />
          </Press>
        );
      })}
    </View>
  );
}

/** The picture runs off the right edge, beside the title and never under it. */
export function DetailHeader({
  label,
  title,
  picture,
  left,
  right,
}: {
  label: string;
  title: string;
  picture?: ReactNode;
  left: ReactNode;
  right?: ReactNode;
}) {
  const ink = useLabelInk();
  return (
    <View style={styles.detailHeader}>
      <View style={styles.between}>
        {left}
        <View style={styles.tight}>{right}</View>
      </View>
      <View style={styles.detailTitle}>
        <View style={[styles.fill, { gap: 8 }]}>
          <Text variant="heading" theme="lilac" quiet ink={ink}>
            {label}
          </Text>
          <Text variant="display" theme="lilac" role="heading">
            {title}
          </Text>
        </View>
        {picture && <View style={styles.detailPicture}>{picture}</View>}
      </View>
    </View>
  );
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <View role="tablist" aria-label={label} style={styles.tight}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Press
            key={option.value}
            role="tab"
            aria-selected={active}
            corner={PILL}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => onChange(option.value)}
            style={[styles.tab, active && { backgroundColor: color.lilac.ink }]}
          >
            <Text
              theme="lilac"
              ink={active ? color.lilac.onInk : color.lilac.ink}
              style={styles.centred}
            >
              {option.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

/** Thin coloured circles in the corners of white and quiet cards. */
function Arcs() {
  return (
    <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, styles.arcs]}>
      <Svg width={110} height={110} style={{ position: 'absolute', left: -40, top: -40 }}>
        <Circle cx={55} cy={55} r={54} stroke={color.lilac.main} fill="none" />
      </Svg>
      <Svg width={110} height={110} style={{ position: 'absolute', right: -40, top: -56 }}>
        <Circle cx={55} cy={55} r={54} stroke={color.mint.main} fill="none" />
      </Svg>
      <Svg width={150} height={150} style={{ position: 'absolute', right: -30, bottom: -118 }}>
        <Circle cx={75} cy={75} r={74} stroke={color.rose.main} fill="none" />
      </Svg>
    </View>
  );
}

/** The white sheet with the trust summary. */
export function SummarySheet({
  label,
  figure,
  text,
  picture,
  action,
}: {
  label: string;
  figure: string;
  text: string;
  picture?: ReactNode;
  action?: Action;
}) {
  return (
    <View style={styles.sheet}>
      <Arcs />
      {picture && <View style={styles.sheetPicture}>{picture}</View>}
      <View style={styles.fill}>
        <View style={action && styles.besideAction}>
          <Text variant="label" theme="lilac" quiet ink={color.lilac.quiet}>
            {label}
          </Text>
          <Text variant="display" theme="lilac">
            {figure}
          </Text>
        </View>
        <Text variant="label" theme="lilac" quiet ink={color.lilac.quiet} style={styles.sheetText}>
          {text}
        </Text>
      </View>
      {action && (
        <View style={styles.sheetAction}>
          <SmallButton {...action} />
        </View>
      )}
    </View>
  );
}

export interface Day {
  key: string;
  weekday: string;
  date: string;
  /** Read aloud, such as "Friday 14 June". */
  label: string;
}

/** The white block with the month, an add button and the days. */
export function DateHeader({
  month,
  onMonth,
  add,
  days,
  selected,
  onSelect,
}: {
  month: string;
  onMonth: () => void;
  add: { label: string; onPress: () => void };
  days: readonly Day[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  return (
    <View style={styles.dateHeader}>
      <View style={styles.between}>
        <Press corner={8} onPress={onMonth} style={styles.month}>
          <Text variant="title" theme="lilac" style={styles.shrink}>
            {month}
          </Text>
          <Icon name="down" ink={color.lilac.ink} />
        </Press>
        <RoundButton icon="plus" outline {...add} />
      </View>
      <View role="radiogroup" aria-label={month} style={styles.tight}>
        {days.map(({ key, weekday, date, label }) => {
          const active = key === selected;
          const ink = active ? color.lilac.onInk : color.lilac.ink;
          return (
            <Press
              key={key}
              role="radio"
              aria-label={label}
              aria-checked={active}
              corner={PILL}
              onPress={() => onSelect(key)}
              style={[styles.day, active && { backgroundColor: color.lilac.ink }]}
            >
              <Text variant="label" theme="lilac" quiet ink={active ? ink : color.lilac.quiet}>
                {weekday}
              </Text>
              <Text variant="heading" theme="lilac" quiet={!active} ink={ink}>
                {date}
              </Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/** One time in the day, with a dotted line above it. */
export function TimeSlot({
  hour,
  half,
  children,
}: {
  hour: string;
  /** AM or PM. */
  half: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.slot}>
      <View accessible style={styles.hour}>
        <Text variant="title" theme="lilac">
          {hour}
        </Text>
        <Text variant="label" theme="lilac" quiet ink={color.lilac.quiet} style={styles.half}>
          {half}
        </Text>
      </View>
      <View style={styles.fill}>{children}</View>
    </View>
  );
}

/** A Reality Check, warranty or delivery. */
export function EventCard({
  tone = 'rose',
  first,
  second,
  time,
  picture,
  ...head
}: CardHead & {
  tone?: 'rose' | 'lilac';
  first: Figure;
  second?: Figure;
  time?: string;
  picture?: ReactNode;
}) {
  const [outer, inner] =
    tone === 'rose' ? [color.rose.main, color.rose.inner] : [color.lilac.main, color.lilac.light];
  return (
    <View style={[styles.featureCard, { backgroundColor: outer }]}>
      <CardTop {...head} />
      <View style={[styles.inner, { backgroundColor: inner }]}>
        <StaggeredFigures first={first} second={second} time={time} large={false} divider={outer} />
        <FitPicture>{picture}</FitPicture>
      </View>
    </View>
  );
}

/** The empty state. `strong` is the one bold phrase in the design. */
export function QuietCard({ text, strong }: { text: string; strong?: string }) {
  return (
    <View style={styles.quiet}>
      <Arcs />
      <Text theme="lilac" style={styles.centred}>
        {text}
      </Text>
      {strong && (
        <Text theme="lilac" strong style={styles.centred}>
          {strong}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  centred: { textAlign: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tight: { flexDirection: 'row', gap: space.tight },
  round: {
    width: size.button,
    height: size.button,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.lilac.white,
  },
  small: { width: size.small, height: size.small, alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: 1, borderColor: color.lilac.chipBorder },
  chip: {
    minHeight: size.small,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: color.lilac.chipBorder,
  },
  figures: { flexDirection: 'row' },
  firstFigure: {
    minWidth: 80,
    paddingTop: 18,
    paddingBottom: space.margin,
    paddingLeft: 20,
    paddingRight: 12,
    justifyContent: 'space-between',
  },
  secondFigure: { paddingTop: 75, paddingBottom: space.margin, paddingHorizontal: 14 },
  line: { width: 1 },
  time: { gap: 4 },
  largeTop: { paddingTop: 17, paddingBottom: 14 },
  more: { marginTop: -4 },
  moreLarge: { marginTop: -9 },
  featureCard: { borderRadius: radius.lilac.card, padding: space.tight, overflow: 'hidden' },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingLeft: 20,
    paddingRight: 8,
    paddingTop: 12,
    paddingBottom: 12,
  },
  inner: {
    flexDirection: 'row',
    minHeight: 146,
    borderRadius: radius.lilac.inner,
    backgroundColor: color.lilac.light,
    overflow: 'hidden',
  },
  featureInner: { minHeight: 161 },
  picture: { flex: 1, minWidth: 0, justifyContent: 'center' },
  fitted: { alignSelf: 'flex-end', transformOrigin: 'right' },
  openButton: { justifyContent: 'flex-end', padding: 12 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 3,
    paddingRight: 24,
    borderRadius: PILL,
  },
  rowCircle: {
    width: 58,
    height: 58,
    borderRadius: PILL,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowPanel: {
    gap: 8,
    padding: space.margin,
    borderTopLeftRadius: radius.lilac.card,
    borderTopRightRadius: radius.lilac.card,
    backgroundColor: color.lilac.main,
  },
  bottomBar: { flexDirection: 'row', alignSelf: 'center', gap: space.tight },
  barButton: {
    width: size.button,
    height: size.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barSelected: { width: 100, backgroundColor: color.lilac.ink },
  detailHeader: { gap: 28, padding: space.margin, backgroundColor: color.lilac.light },
  detailTitle: { flexDirection: 'row', gap: 12, paddingLeft: 15 },
  detailPicture: { width: '40%', marginRight: -space.margin, alignItems: 'flex-end' },
  tab: {
    flex: 1,
    minHeight: size.small,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.lilac.tab,
  },
  arcs: { overflow: 'hidden' },
  sheet: {
    minHeight: 168,
    flexDirection: 'row',
    gap: space.margin,
    padding: space.bottom,
    borderTopLeftRadius: radius.lilac.sheet,
    borderTopRightRadius: radius.lilac.sheet,
    backgroundColor: color.lilac.white,
    overflow: 'hidden',
  },
  sheetText: { marginTop: 22 },
  besideAction: { paddingRight: 36 },
  sheetAction: { position: 'absolute', top: 12, right: 12 },
  sheetPicture: { width: '47%', marginBottom: -space.bottom, justifyContent: 'flex-end' },
  dateHeader: {
    gap: space.bottom,
    padding: space.margin,
    paddingBottom: space.bottom,
    borderBottomLeftRadius: radius.lilac.card,
    borderBottomRightRadius: radius.lilac.card,
    backgroundColor: color.lilac.white,
  },
  month: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, flexShrink: 1 },
  day: {
    flex: 1,
    maxWidth: 48,
    minHeight: 64,
    gap: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.lilac.day,
  },
  slot: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: space.margin,
    borderTopWidth: 1,
    borderStyle: 'dotted',
    borderColor: color.lilac.dash,
  },
  hour: { flexDirection: 'row', minWidth: 56, marginTop: -3 },
  half: { paddingTop: 25, paddingLeft: 7 },
  quiet: {
    minHeight: 100,
    padding: space.margin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lilac.card,
    backgroundColor: color.lilac.stoneRaised,
    overflow: 'hidden',
  },
});
