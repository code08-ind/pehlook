import { space } from '@pehlook/design-system';
import { Button, Card, Screen, Text } from '@pehlook/design-system/native';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHealth } from '../core/api';
import { t } from '../core/text';

/** Shows that the app reaches the API. The real Home screen is built in P4-01. */
export default function Home() {
  const insets = useSafeAreaInsets();
  const health = useHealth();
  return (
    <Screen style={{ paddingTop: insets.top + space.margin, gap: space.row }}>
      <Text variant="display" accessibilityRole="header">
        {t('home.title')}
      </Text>
      <Card tone={health.isError ? 'pink' : 'peri'}>
        <Text variant="row" accessibilityLiveRegion="polite">
          {t(
            health.isPending ? 'service.checking' : health.isError ? 'service.down' : 'service.ok',
          )}
        </Text>
      </Card>
      <View style={{ flex: 1 }}>
        <Text>{t('home.empty')}</Text>
      </View>
      {health.isError && <Button onPress={() => void health.refetch()}>{t('app.tryAgain')}</Button>}
    </Screen>
  );
}
