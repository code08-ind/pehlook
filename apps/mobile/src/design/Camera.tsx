import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../lib/text';
import { CameraScreen, ErrorNote, Surface } from '../ui';

const none = () => undefined;

export function Camera() {
  const { top, bottom } = useSafeAreaInsets();
  const [closed, setClosed] = useState(false);
  if (closed) return <ErrorNote>{t('ui.close')}</ErrorNote>;
  return (
    <CameraScreen
      top={top}
      bottom={bottom}
      picture={
        <View style={StyleSheet.absoluteFill}>
          <Surface fill="coral" corner={0} />
        </View>
      }
      title="Scan a tag"
      text="Hold it steady"
      left={{ icon: 'back', label: t('ui.back'), onPress: none }}
      right={{ icon: 'question', label: 'Help', onPress: none }}
      controlsLabel="Camera controls"
      controls={[
        { icon: 'flash', label: 'Flash', onPress: none },
        { icon: 'photo', label: 'Gallery', onPress: none },
        { icon: 'link', label: 'Paste a link', onPress: none, disabled: true },
        { icon: 'close', label: t('ui.close'), onPress: () => setClosed(true), red: true },
      ]}
    />
  );
}
