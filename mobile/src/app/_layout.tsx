import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OfflineBanner } from '@/components/OfflineBanner';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CityProvider, useCity } from '@/lib/city';
import { C } from '@/lib/theme';
import { TicketsProvider } from '@/lib/tickets';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready } = useAuth();
  const { ready: cityReady } = useCity();
  useEffect(() => {
    if (ready && cityReady) SplashScreen.hideAsync().catch(() => {});
  }, [ready, cityReady]);
  if (!ready || !cityReady) return null;
  return (
    <>
      <StatusBar style="dark" />
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerTintColor: C.ink,
          headerStyle: { backgroundColor: C.paper },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: C.paper },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="movie/[slug]" options={{ title: '' }} />
        <Stack.Screen name="event/[id]" options={{ title: '' }} />
        <Stack.Screen name="book/[id]" options={{ title: 'Pick your seats', headerStyle: { backgroundColor: C.ink }, headerTintColor: C.white }} />
        <Stack.Screen name="booking/[ref]" options={{ title: 'Your tickets' }} />
        <Stack.Screen name="pay" options={{ presentation: 'modal', title: 'Payment', gestureEnabled: false }} />
        <Stack.Screen name="sign-in" options={{ presentation: 'modal', title: 'Sign in' }} />
        <Stack.Screen name="sign-up" options={{ presentation: 'modal', title: 'Create account' }} />
        <Stack.Screen name="cities" options={{ presentation: 'modal', title: 'Choose your city' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <CityProvider>
            <TicketsProvider>
              <Root />
            </TicketsProvider>
          </CityProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
