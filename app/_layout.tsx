import '../global.css';
import React, { useEffect } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Slot } from 'expo-router';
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

  const showTabs = isHydrated && hasToken && (!isAppLockEnabled || isUnlocked);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={colors.isDark ? 'light' : 'dark'} />

      {/* Always mount Expo Router Slot so splash screen hides reliably on frame 1 */}
      <View style={{ flex: 1, opacity: showTabs ? 1 : 0 }} pointerEvents={showTabs ? 'auto' : 'none'}>
        <Slot />
      </View>

      {!isHydrated && (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: colors.bg,
              alignItems: 'center',
              justifyContent: 'center',
            },
          ]}
        >
          <ActivityIndicator color={colors.accent} />
        </View>
      )}

      {isHydrated && !hasToken && (
        <View style={StyleSheet.absoluteFill}>
          <OnboardingScreen />
        </View>
      )}

      {isHydrated && hasToken && isAppLockEnabled && !isUnlocked && (
        <View style={StyleSheet.absoluteFill}>
          <BiometricLockScreen />
        </View>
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
