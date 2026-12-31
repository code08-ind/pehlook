import { space } from '@pehlook/tokens';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, View } from 'react-native';
import { t } from '../src/lib/text';
import { Button, Screen, Text } from '../src/ui';

/** An old or mistyped link. */
export default function NotFound() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Screen style={{ paddingTop: insets.top, paddingBottom: insets.bottom + space.bottom }}>
      <View style={styles.middle}>
        <Text variant="title" role="heading" style={styles.centred}>
          {t('notFound.title')}
        </Text>
      </View>
      <Button onPress={() => router.replace('/')}>{t('notFound.start')}</Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, justifyContent: 'center' },
  centred: { textAlign: 'center' },
});
