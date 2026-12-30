import { Button, Logo, Screen, Text } from '@pehlook/design-system/native';
import { space } from '@pehlook/design-system';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../core/text';

export default function Opening() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Screen
      background="brand"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom + space.bottom }}
    >
      <View style={styles.middle}>
        <Logo size={96} />
        <Text variant="display" accessibilityRole="header">
          {t('app.name')}
        </Text>
        <Text style={styles.centred}>{t('app.tagline')}</Text>
      </View>
      <Button onPress={() => router.replace('/home')}>{t('app.continue')}</Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.row },
  centred: { textAlign: 'center' },
});
