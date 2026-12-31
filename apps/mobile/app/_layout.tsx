import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Urbanist_400Regular } from '@expo-google-fonts/urbanist/400Regular';
import { Urbanist_500Medium } from '@expo-google-fonts/urbanist/500Medium';
import { Urbanist_700Bold } from '@expo-google-fonts/urbanist/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

void SplashScreen.preventAutoHideAsync();
// Always asks, even when the browser thinks it is offline, so a screen says so instead of waiting.
const queryClient = new QueryClient({
  defaultOptions: { queries: { networkMode: 'always', retry: 1 } },
});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Poppins_500Medium,
    Urbanist_400Regular,
    Urbanist_500Medium,
    Urbanist_700Bold,
  });
  const ready = loaded || error !== null;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
