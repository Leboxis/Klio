import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Tabs, useRouter } from 'expo-router';
import { Folder, Heart, Settings, Tag } from 'lucide-react-native';
import { useKlioColors } from '@/src/theme/colors';

const TAB_META: Record<string, { label: string; href: '/' | '/favorites' | '/tags' | '/settings'; icon: typeof Folder }> = {
  index: { label: 'Accueil', href: '/', icon: Folder },
  favorites: { label: 'Favoris', href: '/favorites', icon: Heart },
  tags: { label: 'Tags', href: '/tags', icon: Tag },
  settings: { label: 'Réglages', href: '/settings', icon: Settings },
};

export default function TabsLayout() {
  const colors = useKlioColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state }) => (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: Math.max(insets.bottom, 12),
          }}
        >
          <View
            style={{
              borderRadius: 24,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: colors.isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
              backgroundColor:
                Platform.OS === 'ios'
                  ? 'transparent'
                  : colors.isDark
                    ? 'rgba(30, 31, 34, 0.96)'
                    : 'rgba(255, 255, 255, 0.96)',
              shadowColor: '#000',
              shadowOpacity: colors.isDark ? 0.34 : 0.1,
              shadowRadius: 20,
              shadowOffset: { width: 0, height: 8 },
            }}
          >
            {Platform.OS === 'ios' && (
              <BlurView
                intensity={75}
                tint={colors.isDark ? 'dark' : 'light'}
                style={{ position: 'absolute', inset: 0 }}
              />
            )}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 6,
                paddingVertical: 6,
                backgroundColor: colors.isDark
                  ? 'rgba(30, 31, 34, 0.72)'
                  : 'rgba(255, 255, 255, 0.78)',
              }}
            >
              {state.routes.map((route, index) => {
                const isFocused = state.index === index;
                const meta = TAB_META[route.name] ?? { label: route.name, href: '/' as const, icon: Folder };
                const Icon = meta.icon;

                return (
                  <Pressable
                    key={route.key}
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      if (!isFocused) {
                        router.navigate(meta.href);
                      }
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isFocused }}
                    accessibilityLabel={meta.label}
                    style={({ pressed }) => ({
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingVertical: 8,
                      borderRadius: 18,
                      backgroundColor: isFocused ? colors.accentSoft : 'transparent',
                      gap: 3,
                      transform: [{ scale: pressed ? 0.96 : 1 }],
                    })}
                  >
                    <Icon
                      size={20}
                      color={isFocused ? colors.accent : colors.muted}
                      strokeWidth={isFocused ? 2.2 : 1.8}
                      fill={isFocused && route.name === 'favorites' ? colors.accent : 'transparent'}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: isFocused ? '700' : '500',
                        color: isFocused ? colors.accent : colors.muted,
                        letterSpacing: -0.1,
                      }}
                    >
                      {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="favorites" />
      <Tabs.Screen name="tags" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
