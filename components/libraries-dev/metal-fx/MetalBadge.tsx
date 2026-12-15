import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export type MetalPreset = 'chromatic' | 'silver' | 'gold' | 'obsidian';
export type MetalTheme = 'dark' | 'light';

export interface MetalBadgeProps {
  children?: string;
  preset?: MetalPreset;
  theme?: MetalTheme;
  scale?: number;
  style?: StyleProp<ViewStyle>;
}

export function MetalBadge({
  children = 'PRO',
  preset = 'chromatic',
  theme = 'dark',
  scale = 1,
  style,
}: MetalBadgeProps) {
  const isDark = theme === 'dark';
  const height = Math.round(26 * scale);
  const padH = Math.round(11 * scale);
  const borderColor =
    preset === 'chromatic'
      ? isDark
        ? 'rgba(123, 192, 255, 0.55)'
        : 'rgba(0, 122, 255, 0.35)'
      : isDark
        ? 'rgba(255, 255, 255, 0.24)'
        : 'rgba(24, 24, 26, 0.16)';

  const stops: [string, string, string] =
    preset === 'chromatic'
      ? isDark
        ? ['#232938', '#33415C', '#1F2430']
        : ['#F1F5FF', '#DCEBFF', '#F8FAFF']
      : isDark
        ? ['#2B2D33', '#3D404A', '#24262B']
        : ['#F4F4F6', '#E4E4EA', '#FAFAFC'];

  return (
    <View
      style={[
        {
          height,
          paddingHorizontal: padH,
          borderRadius: height / 2,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <View style={{ position: 'absolute', inset: 0 }}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="klioMetalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={stops[0]} />
              <Stop offset="50%" stopColor={stops[1]} />
              <Stop offset="100%" stopColor={stops[2]} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#klioMetalGrad)" />
        </Svg>
      </View>
      <Text
        style={{
          fontSize: Math.round(11.5 * scale),
          fontWeight: '700',
          letterSpacing: 0.3,
          color: isDark ? '#F5F5F7' : '#18181A',
        }}
      >
        {children}
      </Text>
    </View>
  );
}
