import { chartGeometry, color, moveRange, radius, space, type ChartRange } from '@pehlook/tokens';
import { useId, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop, Svg } from 'react-native-svg';
import { t } from '../lib/text';
import { Press, Surface, Text } from './base';
import { Slide, useSliderKeys } from './slide';

export interface ChartPoint {
  label: string;
  value: number;
  /** The value as a person reads it, such as "₹400". */
  text: string;
  /** A second line, on the same scale. */
  second?: { value: number; text: string };
}

export interface ChartProps {
  points: readonly ChartPoint[];
  range?: ChartRange;
  /** The pink answer above one point. */
  callout?: { index: number; figure: string; text: string };
  height?: number;
}

/** The line chart from R3. Each month name reads out its values, which is the table for screen readers. */
export function LineAreaChart({ points, range, callout, height = 200 }: ChartProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [width, setWidth] = useState(0);
  const [calloutWidth, setCalloutWidth] = useState(0);
  const all = points.flatMap(({ value, second }) => (second ? [value, second.value] : [value]));
  const shape = { width, height, max: Math.max(...all, 0) };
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
  const draw = (ink: string, fade: string) => (
    <>
      <Path d={main.hatch} stroke={`url(#${fade})`} strokeWidth={2} />
      <Path d={main.line} stroke={ink} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  );
  return (
    <View style={{ gap: space.button }}>
      {callout && (
        <View
          onLayout={({ nativeEvent }) => setCalloutWidth(nativeEvent.layout.width)}
          style={[
            styles.callout,
            {
              marginLeft: Math.max(
                0,
                Math.min((mark?.x ?? 0) - calloutWidth / 2, width - calloutWidth),
              ),
            },
          ]}
        >
          <Surface fill="callout" corner={18} />
          <Text variant="number" quiet>
            {callout.figure}
          </Text>
          <Text variant="caption" quiet>
            {callout.text}
          </Text>
        </View>
      )}
      <View
        aria-hidden
        style={{ height }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        {width > 0 && (
          // Android doesn't redraw when only a clip shape changes, so a new range draws a new picture.
          <Svg key={`${from} ${to}`} width={width} height={height} style={styles.svg}>
            <Defs>
              {[color.chart.peri, color.chart.pink].map((ink, index) => (
                <LinearGradient
                  key={ink}
                  id={`${id}${index}`}
                  gradientUnits="userSpaceOnUse"
                  x1={0}
                  y1={0}
                  x2={0}
                  y2={height}
                >
                  <Stop offset={0} stopColor={ink} />
                  <Stop offset={1} stopColor={ink} stopOpacity={0.1} />
                </LinearGradient>
              ))}
              <ClipPath id={`${id}in`}>
                <Rect x={from} y={-4} width={Math.max(0, to - from)} height={height + 8} />
              </ClipPath>
              <ClipPath id={`${id}out`}>
                <Rect x={-4} y={-4} width={from + 4} height={height + 8} />
                <Rect x={to} y={-4} width={Math.max(0, width - to) + 4} height={height + 8} />
              </ClipPath>
            </Defs>
            <G clipPath={range ? `url(#${id}out)` : undefined}>
              {draw(color.chart.peri, `${id}0`)}
            </G>
            {range && <G clipPath={`url(#${id}in)`}>{draw(color.chart.pink, `${id}1`)}</G>}
            {second && (
              <Path
                d={second.line}
                stroke={color.chart.coral}
                strokeWidth={2}
                strokeLinecap="round"
                fill="none"
              />
            )}
            {mark && (
              <Circle
                cx={mark.x}
                cy={mark.y}
                r={5}
                fill={color.chart.pink}
                stroke={color.glass.white}
                strokeWidth={2}
              />
            )}
          </Svg>
        )}
      </View>
    </View>
  );
}

/** Month names, evenly spaced. Each one reads out its values. */
export function ChartAxis({ points }: { points: readonly ChartPoint[] }) {
  return (
    <View style={styles.axis}>
      {points.map(({ label, text, second }) => (
        <View
          key={label}
          accessible
          role="img"
          aria-label={[label, text, second?.text].filter(Boolean).join(', ')}
        >
          <Text variant="label" quiet>
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function ChartLegend({
  items,
}: {
  items: readonly { label: string; tone: keyof typeof color.chart }[];
}) {
  return (
    <View style={styles.legend}>
      {items.map(({ label, tone }) => (
        <View key={label} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: color.chart[tone] }]} />
          <Text>{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Drag an end to change the range, or the middle to move it. */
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
  const last = labels.length - 1;
  const [width, setWidth] = useState(0);
  const drag = useRef<{ start: ChartRange; part: 'from' | 'to' | 'all' }>({
    start: value,
    part: 'all',
  });
  const step = last > 0 ? width / last : 0;
  const [from, to] = value;
  const move = (part: 'from' | 'to' | 'all', steps: number) =>
    onChange(moveRange(value, part, Math.min(last, Math.max(-last, steps)), last));
  const keys = useSliderKeys((steps, shift) => move(shift ? 'to' : 'all', steps));
  const actions = {
    increment: () => move('all', 1),
    decrement: () => move('all', -1),
    startEarlier: () => move('from', -1),
    startLater: () => move('from', 1),
    endEarlier: () => move('to', -1),
    endLater: () => move('to', 1),
  };
  return (
    <Slide
      onStart={(at) => {
        const near = Math.min(24, ((to - from) * step) / 3);
        const part = at < from * step + near ? 'from' : at > to * step - near ? 'to' : 'all';
        drag.current = { start: value, part };
      }}
      onMove={(distance) => {
        if (step === 0) return;
        const { start, part } = drag.current;
        const next = moveRange(start, part, Math.round(distance / step), last);
        if (next[0] !== from || next[1] !== to) onChange(next);
      }}
    >
      <View
        {...keys.props}
        accessible
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={from}
        aria-valuetext={`${labels[from] ?? ''} – ${labels[to] ?? ''}`}
        accessibilityActions={[
          { name: 'increment' },
          { name: 'decrement' },
          { name: 'startEarlier', label: t('chart.startEarlier') },
          { name: 'startLater', label: t('chart.startLater') },
          { name: 'endEarlier', label: t('chart.endEarlier') },
          { name: 'endLater', label: t('chart.endLater') },
        ]}
        onAccessibilityAction={({ nativeEvent }) =>
          actions[nativeEvent.actionName as keyof typeof actions]?.()
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={[styles.rail, keys.outline]}
      >
        <View style={[styles.handle, { left: from * step, width: (to - from) * step }]}>
          <View style={styles.handleMark} />
          <View style={styles.handleMark} />
        </View>
      </View>
    </Slide>
  );
}

/** Week, Month and Year: separate buttons, with black glass on the chosen one. */
export function Choice<T extends string>({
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
    <View role="radiogroup" aria-label={label} style={styles.choice}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Press
            key={option.value}
            role="radio"
            aria-checked={selected}
            onPress={() => onChange(option.value)}
            style={styles.choiceButton}
          >
            <Surface
              fill={selected ? 'blackGlass' : color.glass.row}
              corner={radius.glass.button}
            />
            <Text ink={selected ? color.glass.onInk : color.glass.ink}>{option.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  callout: {
    alignSelf: 'flex-start',
    gap: 7,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    maxWidth: '80%',
  },
  svg: { overflow: 'visible' },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  rail: {
    height: 20,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: color.glass.white,
    backgroundColor: color.glass.rail,
  },
  handle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: color.glass.ink,
  },
  handleMark: { width: 1, height: 8, backgroundColor: color.glass.white },
  choice: { flexDirection: 'row', justifyContent: 'center', gap: space.button },
  choiceButton: {
    minWidth: 76,
    minHeight: 56,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
