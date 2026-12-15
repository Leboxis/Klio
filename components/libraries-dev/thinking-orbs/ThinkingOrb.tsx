import React, { useEffect } from 'react';
import { type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

export type OrbTheme = 'auto' | 'dark' | 'light';
export type OrbState = 'working' | 'searching' | 'thinking' | 'idle';
export type OrbSize = 20 | 64;

export interface ThinkingOrbProps {
  state?: OrbState;
  size?: OrbSize;
  theme?: OrbTheme;
  speed?: number;
  paused?: boolean;
  displaySize?: number;
  style?: ViewStyle;
}

const DOT_COUNT = 8;

export function ThinkingOrb({
  state = 'working',
  size = 20,
  theme = 'dark',
  speed = 1,
  paused = false,
  displaySize,
  style,
}: ThinkingOrbProps) {
  const rotation = useSharedValue(0);
  const px = displaySize ?? size;
  const dotColor = theme === 'light' ? '#007AFF' : '#389BFF';
  const durationMs = Math.max(450, Math.round((state === 'searching' ? 950 : 1250) / Math.max(0.25, speed)));

  useEffect(() => {
    if (paused) return;
    rotation.value = 0;
    rotation.value = withRepeat(
      withTiming(360, { duration: durationMs, easing: Easing.linear }),
      -1,
      false,
    );
  }, [paused, durationMs, rotation]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const cx = px / 2;
  const cy = px / 2;
  const ringR = px * 0.34;
  const baseDotR = Math.max(1.3, px * 0.085);

  return (
    <Animated.View
      style={[
        { width: px, height: px, alignItems: 'center', justifyContent: 'center' },
        animStyle,
        style,
      ]}
    >
      <Svg width={px} height={px} viewBox={`0 0 ${px} ${px}`}>
        {Array.from({ length: DOT_COUNT }).map((_, i) => {
          const angle = (i / DOT_COUNT) * Math.PI * 2;
          const x = cx + Math.cos(angle) * ringR;
          const y = cy + Math.sin(angle) * ringR;
          const t = (i + 1) / DOT_COUNT;
          return (
            <Circle
              key={i}
              cx={x}
              cy={y}
              r={baseDotR * (0.55 + 0.55 * t)}
              fill={dotColor}
              fillOpacity={0.2 + 0.8 * t}
            />
          );
        })}
      </Svg>
    </Animated.View>
  );
}
