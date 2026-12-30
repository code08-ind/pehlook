import { useId, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text as NativeText,
  View,
  type StyleProp,
  type TextProps as NativeTextProps,
  type ViewStyle,
} from 'react-native';
import { Circle, ClipPath, Defs, LinearGradient, Path, Rect, Stop, Svg } from 'react-native-svg';
import { chartGeometry, logo, smoothCornerPath, splitByFont } from '@pehlook/tokens';
import {
  color,
  gradient,
  HINDI_LINE_HEIGHT,
  motion,
  radius,
  size,
  space,
  type,
  type Gradient,
  type GradientName,
  type TextStyleName,
  type Theme,
} from '@pehlook/tokens';

/** The names the app must use when it loads the fonts. */
export const fontFamily = { main: 'Urbanist_500Medium', fallback: 'Poppins_500Medium' } as const;

export interface TextProps extends Omit<NativeTextProps, 'children'> {
  children: string;
  variant?: TextStyleName;
  theme?: Theme;
}

/** Applies Poppins to ₹ and Hindi, because phones don't swap single letters reliably. */
export function Text({ children, variant = 'body', theme = 'glass', style, ...rest }: TextProps) {
  const [fontSize, line] = type[theme][variant];
  const hindi = /[\u0900-\u097F]/.test(children);
  return (
    <NativeText
      {...rest}
      style={[
        {
          color: color[theme].ink,
          fontFamily: fontFamily.main,
          fontSize,
          lineHeight: hindi ? Math.round(line * HINDI_LINE_HEIGHT) : line,
          letterSpacing: fontSize >= 28 && !hindi ? -fontSize / 100 : 0,
        },
        style,
      ]}
    >
      {splitByFont(children).map((part, index) =>
        part.fallback ? (
          <NativeText key={index} style={{ fontFamily: fontFamily.fallback }}>
            {part.text}
          </NativeText>
        ) : (
          part.text
        ),
      )}
    </NativeText>
  );
}

function GradientStops({ id, value }: { id: string; value: Gradient }) {
  const end = { 90: [1, 0], 135: [1, 1], 180: [0, 1] }[value.angle];
  return (
    <LinearGradient id={id} x1={0} y1={0} x2={end[0]} y2={end[1]}>
      {value.stops.map(([stopColor, at]) => (
        <Stop key={at} offset={at / 100} stopColor={stopColor} />
      ))}
    </LinearGradient>
  );
}

/** Fills its parent with a gradient, or black glass, in a smooth-cornered shape. */
function Surface({ fill, corner }: { fill: GradientName | 'blackGlass' | string; corner: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { width, height } = box;
  const named = fill in gradient ? gradient[fill as GradientName] : undefined;
  const glass = fill === 'blackGlass';
  const path = smoothCornerPath(width - 1, height - 1, corner);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
    >
      {width > 1 && height > 1 && (
        <Svg width={width} height={height}>
          <Defs>
            {named && <GradientStops id={id} value={named} />}
            <ClipPath id={`${id}clip`}>
              <Path d={path} />
            </ClipPath>
          </Defs>
          <Path
            d={path}
            transform="translate(0.5 0.5)"
            fill={glass ? color.glass.ink : named ? `url(#${id})` : fill}
          />
          {glass &&
            [14, 11, 8, 5, 2].map((strokeWidth) => (
              <Path
                key={strokeWidth}
                d={path}
                clipPath={`url(#${id}clip)`}
                transform="translate(0.5 0.5)"
                fill="none"
                stroke={color.glass.inkEdge}
                strokeOpacity={0.2}
                strokeWidth={strokeWidth}
              />
            ))}
          <Path
            d={path}
            transform="translate(0.5 0.5)"
            fill="none"
            stroke={color.glass.white}
            strokeWidth={1}
          />
        </Svg>
      )}
    </View>
  );
}

/** A full-screen background. */
export function Screen({
  background = 'app',
  style,
  children,
}: {
  background?: GradientName;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={styles.screen}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <GradientStops id={id} value={gradient[background]} />
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <View style={[styles.screenContent, style]}>{children}</View>
    </View>
  );
}

export function Card({
  tone,
  style,
  children,
}: {
  tone?: GradientName;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={[styles.card, style]}>
      <Surface fill={tone ?? color.glass.white} corner={radius.glass.card} />
      {children}
    </View>
  );
}

export function Button({
  children,
  onPress,
  tone = 'black',
  disabled = false,
}: {
  children: string;
  onPress: () => void;
  tone?: 'black' | 'white' | 'pink';
  disabled?: boolean;
}) {
  const fill = { black: 'blackGlass', white: color.glass.white, pink: 'pink' }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        disabled && { opacity: motion.disabledOpacity },
        pressed && { transform: [{ scale: motion.pressScale }] },
      ]}
    >
      <Surface fill={fill} corner={radius.glass.button} />
      <Text variant="row" style={tone === 'black' && { color: color.glass.onInk }}>
        {children}
      </Text>
    </Pressable>
  );
}

/** Buttons that sit together are always separate, with one shared gap. */
export function ButtonGroup({
  direction = 'across',
  children,
}: {
  direction?: 'across' | 'down';
  children: ReactNode;
}) {
  return (
    <View style={{ flexDirection: direction === 'across' ? 'row' : 'column', gap: space.button }}>
      {children}
    </View>
  );
}

export function Logo({ size: side = 48, label }: { size?: number; label?: string }) {
  const { letter, stroke, pupil, light } = logo;
  const ink = color.glass.ink;
  const white = color.glass.white;
  return (
    <View accessible={!!label} accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={side} height={side} viewBox={`0 0 ${logo.size} ${logo.size}`}>
        <Path
          d={letter}
          fill="none"
          stroke={ink}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={pupil.x} cy={pupil.y} r={pupil.r} fill={ink} />
        <Circle cx={light.x} cy={light.y} r={light.r} fill={white} />
      </Svg>
    </View>
  );
}

export function LineAreaChart({
  values,
  label,
  width,
  height = 200,
}: {
  values: readonly number[];
  /** Read aloud in place of the picture, so include the main figures. */
  label: string;
  width: number;
  height?: number;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { line, hatch } = chartGeometry(values, { width, height });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={height}>
            <Stop offset={0} stopColor={color.chart.peri} />
            <Stop offset={1} stopColor={color.chart.peri} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={hatch} stroke={`url(#${id})`} strokeWidth={1} />
        <Path
          d={line}
          stroke={color.chart.peri}
          strokeWidth={2}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  screenContent: { flex: 1, paddingHorizontal: space.margin, paddingBottom: space.bottom },
  card: { padding: space.margin + 4 },
  button: {
    minHeight: size.button,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
