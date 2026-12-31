import { color, frost, radius, space } from '@pehlook/tokens';
import { Modal, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Text, type Theme } from './base';

interface Answer {
  label: string;
  onPress: () => void;
}

/** A pop-up question. Back, Escape and the safe answer all do the same thing. A tap outside does nothing. */
export function Question({
  open,
  title,
  text,
  safe,
  other,
  theme = 'glass',
}: {
  open: boolean;
  title: string;
  text?: string;
  /** Changes nothing, such as "Keep them". */
  safe: Answer;
  other: Answer & { deletes?: boolean };
  theme?: Theme;
}) {
  const { bottom } = useSafeAreaInsets();
  const still = useReducedMotion();
  const lilac = theme === 'lilac';
  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={open}
      animationType={still ? 'none' : 'fade'}
      onRequestClose={safe.onPress}
    >
      <View style={[styles.page, lilac ? styles.atBottom : styles.centred]}>
        <View style={styles.shade} />
        <View
          role="alertdialog"
          aria-label={title}
          style={
            lilac
              ? [styles.sheet, { paddingBottom: bottom + space.bottom }]
              : [styles.sheet, styles.panel]
          }
        >
          <Text variant={lilac ? 'title' : 'heading'} theme={theme} role="heading" level={2}>
            {title}
          </Text>
          {text && (
            <Text theme={theme} quiet ink={lilac ? color.lilac.quiet : color.glass.ink}>
              {text}
            </Text>
          )}
          <View style={styles.answers}>
            <Button theme={theme} onPress={safe.onPress}>
              {safe.label}
            </Button>
            <Button theme={theme} tone={other.deletes ? 'pink' : 'grey'} onPress={other.onPress}>
              {other.label}
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  atBottom: { justifyContent: 'flex-end' },
  centred: { justifyContent: 'center', padding: space.margin },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: color.glass.ink,
    opacity: frost.cameraControl,
  },
  sheet: {
    gap: 8,
    padding: space.bottom,
    borderTopLeftRadius: radius.lilac.sheet,
    borderTopRightRadius: radius.lilac.sheet,
    backgroundColor: color.glass.white,
  },
  panel: { borderRadius: radius.glass.card },
  answers: { gap: space.button, paddingTop: space.margin },
});
