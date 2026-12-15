import React, { forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

export interface DistortionWaveHandle {
  play: () => void;
  reverse: () => void;
  reset: () => void;
}

export interface DistortionWaveProps {
  children?: ReactNode;
  palette?: string;
  appearance?: 'auto' | 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
}

export const DistortionWave = forwardRef<DistortionWaveHandle, DistortionWaveProps>(
  function DistortionWave({ children, style }, ref) {
    const scale = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      play: () => {
        scale.value = withSequence(
          withTiming(0.975, { duration: 90, easing: Easing.out(Easing.quad) }),
          withSpring(1, { damping: 14, stiffness: 260 }),
        );
      },
      reverse: () => {
        scale.value = withSpring(1, { damping: 16, stiffness: 240 });
      },
      reset: () => {
        scale.value = 1;
      },
    }));

    const animStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    return <Animated.View style={[animStyle, style]}>{children}</Animated.View>;
  },
);
