import { BlurView } from 'expo-blur';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  AccessibilityInfo,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text as NativeText,
  useWindowDimensions,
  View,
  type ColorValue,
  type ImageSourcePropType,
  type PressableProps,
  type StyleProp,
  type TextProps as NativeTextProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Circle, ClipPath, Defs, LinearGradient, Path, Rect, Stop, Svg } from 'react-native-svg';
import {
  color,
  gradient,
  HINDI_LINE_HEIGHT,
  icons,
  logo,
  motion,
  radius,
  size,
  smoothCornerPath,
  SOLID_ICONS,
  space,
  splitByFont,
  trustLook,
  type,
  type Gradient,
  type GradientName,
  type IconName,
  type Meaning,
  type TextStyleName,
  type Theme,
} from '@pehlook/tokens';

export type { IconName, Meaning, Theme };

/** The names the app must use when it loads the fonts. */
export const fontFamily = {
  main: 'Urbanist_500Medium',
  quiet: 'Urbanist_400Regular',
  strong: 'Urbanist_700Bold',
  fallback: 'Poppins_500Medium',
} as const;

/** True when the person asks for higher contrast. The five weak colours in UI/UX section 5 then become ink. */
export function useHighContrast(): boolean {
  const [high, setHigh] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const query = window.matchMedia('(prefers-contrast: more)');
      const update = () => setHigh(query.matches);
      update();
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    const ios = Platform.OS === 'ios';
    let open = true;
    void (
      ios
        ? AccessibilityInfo.isDarkerSystemColorsEnabled()
        : AccessibilityInfo.isHighTextContrastEnabled()
    ).then((value) => open && setHigh(value));
    const listener = AccessibilityInfo.addEventListener(
      ios ? 'darkerSystemColorsChanged' : 'highTextContrastChanged',
      setHigh,
    );
    return () => {
      open = false;
      listener.remove();
    };
  }, []);
  return high;
}

export interface TextProps extends Omit<NativeTextProps, 'children'> {
  children: string;
  variant?: TextStyleName;
  theme?: Theme;
  /** Regular weight, for descriptions and small lines. */
  quiet?: boolean;
  /** Bold. Only for the one highlighted phrase on a quiet card. */
  strong?: boolean;
  ink?: ColorValue;
  /** With `role="heading"`: 1 is the page title and 2 a card. */
  level?: number;
}

/** In a browser a click also gives focus, but only the keyboard should show the outline. */
export const byKeyboard = ({ target }: { target: unknown }) =>
  (target as { matches?: (selector: string) => boolean } | null)?.matches?.(':focus-visible') ??
  true;

/**
 * Android enlarges small sizes more than large ones, so a fixed line height would cut off letters.
 * With larger text the font's own line height is used instead.
 */
export const useLineHeight = () => {
  const { fontScale } = useWindowDimensions();
  return (line: number) => (Platform.OS === 'android' && fontScale > 1 ? undefined : line);
};
/** From here on text wraps instead of being cut short. */
const LARGE_TEXT = 1.3;

/** Applies Poppins to ₹ and Hindi, because phones don't swap single letters reliably. */
export function Text({
  children,
  variant = 'body',
  theme = 'glass',
  quiet,
  strong,
  ink,
  level,
  numberOfLines,
  style,
  ...rest
}: TextProps) {
  const lineHeight = useLineHeight();
  const { fontScale } = useWindowDimensions();
  const [fontSize, line] = type[theme][variant];
  const hindi = /[\u0900-\u097F]/.test(children);
  return (
    <NativeText
      {...rest}
      {...(level && { 'aria-level': level })}
      numberOfLines={fontScale >= LARGE_TEXT ? undefined : numberOfLines}
      style={[
        {
          color: ink ?? color[theme].ink,
          fontFamily: strong ? fontFamily.strong : quiet ? fontFamily.quiet : fontFamily.main,
          fontSize,
          lineHeight: lineHeight(hindi ? Math.round(line * HINDI_LINE_HEIGHT) : line),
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

export function Icon({
  name,
  side = size.icon,
  ink = color.glass.ink,
  solid = SOLID_ICONS.includes(name),
}: {
  name: IconName;
  side?: number;
  ink?: ColorValue;
  solid?: boolean;
}) {
  return (
    <View aria-hidden style={{ width: side, height: side }}>
      <Svg width={side} height={side} viewBox="0 0 24 24">
        <Path
          d={icons[name]}
          fill={solid ? ink : 'none'}
          stroke={ink}
          strokeWidth={size.iconLine}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  /** Corner of the focus outline. */
  corner?: number;
  children?: ReactNode;
}

/** Every control. Adds the pressed, focus and disabled looks in UI/UX section 9.5. */
export function Press({ style, corner = radius.glass.button, disabled, ...rest }: PressProps) {
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);
  const still = useReducedMotion();
  return (
    <AnimatedPressable
      role="button"
      {...rest}
      aria-disabled={!!disabled}
      disabled={disabled}
      onPressIn={(event) => {
        setPressed(true);
        rest.onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        rest.onPressOut?.(event);
      }}
      onFocus={(event) => {
        setFocused(byKeyboard(event));
        rest.onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        rest.onBlur?.(event);
      }}
      style={[
        {
          borderRadius: corner,
          outlineStyle: 'solid',
          outlineColor: color.glass.ink,
          outlineOffset: 2,
          outlineWidth: focused ? 2 : 0,
          opacity: disabled ? motion.disabledOpacity : 1,
          transform: [{ scale: pressed ? motion.pressScale : 1 }],
          transitionProperty: 'transform',
          transitionDuration: still ? 0 : motion.press,
        },
        style,
      ]}
    />
  );
}

export type Fill = GradientName | 'blackGlass' | (string & {});

export function GradientStops({ id, value }: { id: string; value: Gradient }) {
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
export function Surface({
  fill,
  corner,
  opacity = 1,
}: {
  fill: Fill;
  corner: number;
  opacity?: number;
}) {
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
            fillOpacity={opacity}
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

/** Hides what scrolls under the clock or the bottom bar, by fading it into the page colour. */
export function EdgeFade({
  edge,
  height,
  ink,
}: {
  edge: 'top' | 'bottom';
  height: number;
  ink: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const top = edge === 'top';
  return (
    <View aria-hidden pointerEvents="none" style={[styles.edge, { [edge]: 0, height }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1={0} y1={top ? 1 : 0} x2={0} y2={top ? 0 : 1}>
            <Stop offset={0} stopColor={ink} stopOpacity={0} />
            <Stop offset={0.3} stopColor={ink} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** A full-screen background. Content stays clear of the keyboard and fades out under the clock. */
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
  const { top } = useSafeAreaInsets();
  const { angle, stops } = gradient[background];
  return (
    <View style={styles.screen}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <GradientStops id={id} value={gradient[background]} />
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <KeyboardAvoidingView behavior="padding" style={styles.keyboard}>
        <View style={[styles.screenContent, style]}>{children}</View>
      </KeyboardAvoidingView>
      {top > 0 && angle === 180 && <EdgeFade edge="top" height={top + 8} ink={stops[0][0]} />}
    </View>
  );
}

const BlurTarget = createContext<RefObject<ComponentRef<typeof View> | null> | undefined>(
  undefined,
);
/** Tells Android which view the frosted buttons inside it should blur. Other systems don't need it. */
export const BlurTargetProvider = BlurTarget.Provider;

/** Blurs what is behind its parent, under a thin layer of black or white. */
export function Frost({
  corner,
  strength,
  over = color.glass.white,
}: {
  corner: number;
  strength: number;
  over?: string;
}) {
  const blurTarget = useContext(BlurTarget);
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: corner, overflow: 'hidden', borderWidth: 1, borderColor: over },
        over === color.glass.ink && { borderWidth: 0 },
      ]}
    >
      <BlurView
        intensity={40}
        tint="default"
        blurTarget={blurTarget}
        // Older Android phones can't blur smoothly, so they get the plain layer.
        blurMethod={blurTarget ? 'dimezisBlurViewSdk31Plus' : 'none'}
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: over, opacity: strength }]} />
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

const buttonFill = {
  glass: {
    black: 'blackGlass',
    white: color.glass.white,
    pink: 'pink',
    grey: color.glass.row,
  },
  lilac: {
    black: color.lilac.ink,
    white: color.lilac.white,
    pink: color.rose.row,
    grey: color.lilac.stoneRaised,
  },
} as const;

/** Rounded black glass on Glass screens, and a flat pill on Lilac ones. */
export function Button({
  children,
  onPress,
  tone = 'black',
  disabled = false,
  icon,
  small = false,
  theme = 'glass',
}: {
  children: string;
  onPress: () => void;
  /** Grey is for a second button on white. */
  tone?: keyof (typeof buttonFill)['glass'];
  disabled?: boolean;
  icon?: IconName;
  /** The black button on a card, 40 high. */
  small?: boolean;
  theme?: Theme;
}) {
  const ink = tone === 'black' ? color[theme].onInk : color[theme].ink;
  const lilac = theme === 'lilac';
  const corner = lilac ? radius.lilac.button : small ? radius.glass.black : radius.glass.button;
  return (
    <Press
      corner={corner}
      disabled={disabled}
      hitSlop={small ? 4 : 0}
      onPress={onPress}
      style={[
        styles.button,
        small && styles.smallButton,
        lilac && { backgroundColor: buttonFill.lilac[tone] },
      ]}
    >
      {!lilac && <Surface fill={buttonFill.glass[tone]} corner={corner} />}
      <Text variant={small ? 'label' : 'row'} theme={theme} ink={ink} style={styles.buttonText}>
        {children}
      </Text>
      {icon && <Icon name={icon} ink={ink} side={small ? 20 : size.icon} />}
    </Press>
  );
}

/** Glass square button. The Lilac one is `RoundButton`. */
export function IconButton({
  icon,
  label,
  onPress,
  selected,
  disabled,
  dot,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** The red alert dot. Say what is new in `label` too. */
  dot?: boolean;
}) {
  return (
    <Press
      aria-label={label}
      aria-selected={selected}
      disabled={disabled}
      onPress={onPress}
      style={styles.iconButton}
    >
      <Surface fill={selected ? 'blackGlass' : color.glass.row} corner={radius.glass.button} />
      <Icon name={icon} ink={selected ? color.glass.onInk : color.glass.ink} />
      {dot && <View style={styles.dot} />}
    </Press>
  );
}

/** Buttons that sit together are always separate, with one shared gap. */
export function ButtonGroup({
  direction = 'across',
  label,
  children,
}: {
  direction?: 'across' | 'down';
  label?: string;
  children: ReactNode;
}) {
  return (
    <View
      role="group"
      aria-label={label}
      style={{ flexDirection: direction === 'across' ? 'row' : 'column', gap: space.button }}
    >
      {children}
    </View>
  );
}

/** A person's or product's picture, or a plain icon until there is one. */
export function Photo({
  source,
  side,
  corner,
  fallback = 'person',
  label,
}: {
  source?: ImageSourcePropType;
  side: number;
  corner: number;
  fallback?: IconName;
  label?: string;
}) {
  return (
    <View
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={!label}
      style={[styles.photo, { width: side, height: side, borderRadius: corner }]}
    >
      {source ? (
        <Image source={source} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <Icon name={fallback} side={Math.min(size.icon, side / 2)} />
      )}
    </View>
  );
}

/** Icon tile for a trust label or answer: a square on Glass, a circle on Lilac. */
export function TrustTile({
  meaning,
  theme = 'glass',
  side = size.tile,
}: {
  meaning: Meaning;
  theme?: Theme;
  side?: number;
}) {
  const { icon, tile } = trustLook[meaning];
  const lilac = { tilePeri: color.mint.main, tilePink: color.rose.main, white: color.lilac.main };
  return (
    <View style={[styles.middle, { width: side, height: side }]}>
      {theme === 'glass' ? (
        <Surface fill={tile === 'white' ? color.glass.white : tile} corner={side / 3} />
      ) : (
        <View
          style={[StyleSheet.absoluteFill, { borderRadius: side, backgroundColor: lilac[tile] }]}
        />
      )}
      <Icon name={icon} side={Math.min(size.icon, side * 0.6)} />
    </View>
  );
}

/** The word is always there, so the meaning never depends on colour. */
export function TrustLabel({
  meaning,
  children,
  theme = 'glass',
}: {
  meaning: Meaning;
  children: string;
  theme?: Theme;
}) {
  return (
    <View accessible style={styles.trust}>
      <TrustTile meaning={meaning} theme={theme} side={28} />
      <Text variant="label" theme={theme} style={styles.shrink}>
        {children}
      </Text>
    </View>
  );
}

/** Pink tile and ink text. */
export function ErrorNote({ children, theme = 'glass' }: { children: string; theme?: Theme }) {
  return (
    <View role="alert" style={styles.trust}>
      <TrustTile meaning="no" theme={theme} />
      <Text theme={theme} style={styles.shrink}>
        {children}
      </Text>
    </View>
  );
}

/** Stands in for a part that is still loading. Give it the part's own size and corner. */
export function Skeleton({
  height,
  width = '100%',
  corner,
  theme = 'glass',
}: {
  height: number;
  width?: number | `${number}%`;
  corner: number;
  theme?: Theme;
}) {
  const still = useReducedMotion();
  return (
    <Animated.View
      aria-hidden
      style={[
        {
          height,
          width,
          borderRadius: corner,
          backgroundColor: theme === 'glass' ? color.glass.panel : color.lilac.light,
        },
        !still && {
          animationName: { from: { opacity: 1 }, to: { opacity: 0.4 } },
          animationDuration: motion.loading,
          animationIterationCount: 'infinite',
          animationDirection: 'alternate',
          animationTimingFunction: 'ease-in-out',
        },
      ]}
    />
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  keyboard: { flex: 1 },
  edge: { position: 'absolute', left: 0, right: 0 },
  screenContent: { flex: 1, paddingHorizontal: space.margin, paddingBottom: space.bottom },
  card: { padding: space.margin + 4 },
  button: {
    minHeight: size.button,
    paddingHorizontal: 24,
    paddingVertical: 8,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallButton: { minHeight: size.small, paddingHorizontal: 14, paddingVertical: 4 },
  buttonText: { textAlign: 'center', flexShrink: 1 },
  iconButton: {
    width: size.button,
    height: size.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 13,
    right: 11,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: color.status.dot,
  },
  photo: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: color.glass.row,
    borderWidth: 1,
    borderColor: color.glass.white,
  },
  middle: { alignItems: 'center', justifyContent: 'center' },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
});
