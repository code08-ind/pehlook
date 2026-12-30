import { color, radius, space } from '@pehlook/tokens';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../lib/text';
import { Text } from './base';

const HANDLE = 56;
const clamp = (share: number) => Math.min(1, Math.max(0, share));

/** Two pictures of the same size. Dragging right shows more of the first one. */
export function BeforeAfter({
  before,
  after,
  share,
  onChange,
  height = 260,
}: {
  before: ReactNode;
  after: ReactNode;
  /** How much of "before" shows, from 0 to 1. */
  share: number;
  onChange: (share: number) => void;
  height?: number;
}) {
  const [width, setWidth] = useState(0);
  const drag = useRef({ x: 0, share });
  const room = Math.max(1, width - HANDLE);
  const percent = Math.round(share * 100);
  return (
    <View style={{ gap: space.button }}>
      <View
        style={[styles.picture, { height }]}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        <View style={StyleSheet.absoluteFill}>{after}</View>
        <View style={[styles.before, { width: width * share }]}>
          <View style={{ width, height }}>{before}</View>
        </View>
        {share > 0 && share < 1 && <View style={[styles.edge, { left: width * share - 1 }]} />}
      </View>
      <View
        accessible
        role="slider"
        aria-label={t('ui.compare')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          onChange(clamp(share + (nativeEvent.actionName === 'increment' ? 0.1 : -0.1)))
        }
        hitSlop={14}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent }) => {
          drag.current = { x: nativeEvent.pageX, share };
        }}
        onResponderMove={({ nativeEvent }) => {
          onChange(clamp(drag.current.share + (nativeEvent.pageX - drag.current.x) / room));
        }}
        style={styles.rail}
      >
        <View style={[styles.handle, { left: room * share }]}>
          <View style={styles.mark} />
          <View style={styles.mark} />
        </View>
      </View>
      <View aria-hidden style={styles.words}>
        <Text variant="label">{t('ui.before')}</Text>
        <Text variant="label">{t('ui.after')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  picture: {
    borderRadius: radius.glass.card,
    overflow: 'hidden',
    backgroundColor: color.glass.white,
  },
  before: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  edge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: color.glass.white,
  },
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
    width: HANDLE - 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: color.glass.ink,
  },
  mark: { width: 1, height: 8, backgroundColor: color.glass.white },
  words: { flexDirection: 'row', justifyContent: 'space-between' },
});
