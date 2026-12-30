import { Redirect, useLocalSearchParams } from 'expo-router';
import { Camera } from '../../src/design/Camera';
import { Glass } from '../../src/design/Glass';
import { Lilac } from '../../src/design/Lilac';
import { references } from '../../src/design/References';

/** Every shared part in every state. Only in development and in the browser tests, never in a release. */
export default function Design() {
  const { set } = useLocalSearchParams<{ set: string }>();
  if (!__DEV__ && process.env.EXPO_PUBLIC_DESIGN !== '1') return <Redirect href="/" />;
  if (set === 'lilac') return <Lilac />;
  if (set === 'camera') return <Camera />;
  const Reference = references[set];
  return Reference ? <Reference /> : <Glass />;
}
