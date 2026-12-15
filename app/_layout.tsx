import '../global.css';
import React, { useEffect } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Slot, SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { OverlayProvider } from '@/components/swipeui/lib/overlay-host';
import { ThemeProvider, useTheme } from '@/components/swipeui/lib/theme';
import { SheetProvider } from '@/components/swipeui/sheet/sheet';
import { BiometricLockScreen } from '@/src/components/BiometricLockScreen';
import { GlobalOverlays } from '@/src/components/GlobalOverlays';
import { OnboardingScreen } from '@/src/components/OnboardingScreen';
import { RootErrorBoundary } from '@/src/components/SafeFx';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

function KlioRootShell() {
  const colors = useKlioColors();
  const { setScheme } = useTheme();

  const isHydrated = useKlioStore((s) => s.isHydrated);
  const hasToken = useKlioStore((s) => s.hasToken);
  const isAppLockEnabled = useKlioStore((s) => s.isAppLockEnabled);
  const isUnlocked = useKlioStore((s) => s.isUnlocked);
  const themePreference = useKlioStore((s) => s.themePreference);
  const hydrate = useKlioStore((s) => s.hydrate);
  const lockIfEnabled = useKlioStore((s) => s.lockIfEnabled);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (isHydrated) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  useEffect(() => {
    setScheme(themePreference);
  }, [themePreference, setScheme]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        lockIfEnabled();
      }
    });
    return () => sub.remove();
  }, [lockIfEnabled]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={colors.isDark ? 'light' : 'dark'} />
      {!isHydrated ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : !hasToken ? (
        <OnboardingScreen />
      ) : isAppLockEnabled && !isUnlocked ? (
        <BiometricLockScreen />
      ) : (
        <Slot />
      )}
      <GlobalOverlays />
    </View>
  );
}

export default function RootLayout() {
  return (
    <RootErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <ThemeProvider basePreset="cupertino" preset="cupertino" scheme="system">
            <OverlayProvider>
              <SheetProvider>
                <KlioRootShell />
              </SheetProvider>
            </OverlayProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}
