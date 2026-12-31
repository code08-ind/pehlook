import { color } from '@pehlook/tokens';
import { useRef, useState, type ReactElement } from 'react';
import { Platform, View, type ViewProps, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { byKeyboard } from './base';

// A finger needs more room than the thin bar.
const reach: ViewStyle = { marginVertical: -14, paddingVertical: 14, zIndex: 1 };

/** Follows a finger sideways. Once it starts, the page behind stays still. Up and down scrolls the page. */
export function Slide({
  onStart,
  onMove,
  children,
}: {
  /** Where the finger landed, from the left edge. */
  onStart: (x: number) => void;
  /** How far it has moved since then. */
  onMove: (distance: number) => void;
  children: ReactElement;
}) {
  // Measured from where the finger landed. The gesture's own distance starts a little later.
  const from = useRef(0);
  const pan = usePanGesture({
    // In a browser, up and down belongs to the page. The detector has this setting too, but loses
    // it each time the gesture's settings change (3.3.0), so the gesture itself carries it.
    // @ts-expect-error The library passes it on, but leaves it out of its types.
    touchAction: Platform.OS === 'web' ? 'pan-y' : undefined,
    runOnJS: true,
    activeOffsetX: [-4, 4],
    failOffsetY: [-10, 10],
    onBegin: ({ x, absoluteX }) => {
      from.current = absoluteX;
      onStart(x);
    },
    onUpdate: ({ absoluteX }) => onMove(absoluteX - from.current),
  });
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={reach}>
        {children}
      </View>
    </GestureDetector>
  );
}

interface KeyEvent {
  key: string;
  shiftKey: boolean;
  preventDefault: () => void;
  currentTarget: unknown;
}

/** Runs in a browser only. Phones have accessibility actions instead. */
// React Native's types don't know onKeyDown, which only browsers have.
export const onKeys = (run: (event: KeyEvent) => boolean): ViewProps =>
  Platform.OS === 'web'
    ? ({
        onKeyDown: (event: KeyEvent) => {
          if (run(event)) event.preventDefault();
        },
      } as object)
    : {};

/** Lets a keyboard reach a slider in a browser. `steps` is Infinity for End and -Infinity for Home. */
export function useSliderKeys(move: (steps: number, shift: boolean) => void) {
  const [focused, setFocused] = useState(false);
  const outline: ViewStyle = {
    outlineStyle: 'solid',
    outlineColor: color.glass.ink,
    outlineOffset: 2,
    outlineWidth: focused ? 2 : 0,
  };
  const props: ViewProps | false = Platform.OS === 'web' && {
    tabIndex: 0 as const,
    onFocus: (event) => setFocused(byKeyboard(event)),
    onBlur: () => setFocused(false),
    ...onKeys(({ key, shiftKey }) => {
      const steps = {
        ArrowRight: 1,
        ArrowUp: 1,
        ArrowLeft: -1,
        ArrowDown: -1,
        Home: -Infinity,
        End: Infinity,
      }[key];
      if (steps === undefined) return false;
      // Also after a click: from here on it is the keyboard.
      setFocused(true);
      move(steps, shiftKey);
      return true;
    }),
  };
  return { props, outline };
}
