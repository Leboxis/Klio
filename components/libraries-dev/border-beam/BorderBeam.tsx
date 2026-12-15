import React, { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export type BorderBeamSize = 'sm' | 'md' | 'line' | 'pulse-outside' | 'pulse-inner';
export type BorderBeamTheme = 'dark' | 'light' | 'auto';
export type BorderBeamColorVariant = 'colorful' | 'mono' | 'ocean' | 'sunset';

export interface BorderBeamProps {
  children: ReactNode;
  size?: BorderBeamSize;
  colorVariant?: BorderBeamColorVariant;
  theme?: BorderBeamTheme;
  duration?: number;
  active?: boolean;
  borderRadius?: number;
  strength?: number;
  style?: StyleProp<ViewStyle>;
}

const PALETTES: Record<BorderBeamColorVariant, [string, string, string]> = {
  ocean: ['#389BFF', '#00D4FF', '#6366F1'],
  colorful: ['#389BFF', '#A855F7', '#EC4899'],
  sunset: ['#F59E0B', '#F97316', '#EC4899'],
  mono: ['#94A3B8', '#E2E8F0', '#64748B'],
};

export function BorderBeam({
  children,
  size = 'line',
  colorVariant = 'ocean',
  duration = 2.6,
  active = true,
  borderRadius = 16,
  strength = 0.85,
  style,
}: BorderBeamProps) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const pulse = useSharedValue(0.35);

  useEffect(() => {
    if (!active) {
      pulse.value = withTiming(0, { duration: 240 });
      return;
    }
    const halfMs = Math.max(600, Math.round((duration * 1000) / 2));
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: halfMs, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.32, { duration: halfMs, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [active, duration, pulse]);

  const animatedOverlayStyle = useAnimatedStyle(() => ({
    opacity: pulse.value * strength,
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  };

  const [c1, c2, c3] = PALETTES[colorVariant] ?? PALETTES.ocean;
  const strokeWidth = size === 'pulse-outside' ? 1.8 : 1.5;

  return (
    <View onLayout={onLayout} style={[{ position: 'relative' }, style]}>
      {children}
      {active && box.width > 0 && box.height > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderRadius, overflow: 'hidden' },
            animatedOverlayStyle,
          ]}
        >
          <Svg width={box.width} height={box.height}>
            <Defs>
              <LinearGradient id="klioBeamGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={c1} stopOpacity="0.95" />
                <Stop offset="50%" stopColor={c2} stopOpacity="0.85" />
                <Stop offset="100%" stopColor={c3} stopOpacity="0.95" />
              </LinearGradient>
            </Defs>
            <Rect
              x={strokeWidth / 2}
              y={strokeWidth / 2}
              width={Math.max(1, box.width - strokeWidth)}
              height={Math.max(1, box.height - strokeWidth)}
              rx={borderRadius}
              ry={borderRadius}
              fill="none"
              stroke="url(#klioBeamGrad)"
              strokeWidth={strokeWidth}
            />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}
