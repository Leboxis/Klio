// swipeui:pressable@1.1.0
import { forwardRef, useEffect } from 'react';
import type { ComponentRef } from 'react';
import { Pressable as NativePressable } from 'react-native';
import type { PressableProps as NativePressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import type { AnimatedProps } from 'react-native-reanimated';
import { useHaptics } from '@/components/swipeui/hooks/use-haptics';
import { cn } from '@/components/swipeui/lib/cn';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(NativePressable);
export type PressableProps = Omit<NativePressableProps, 'style'> & {
  /** Optional layout transition for composed controls; derive its values from useMotion. */
  layout?: AnimatedProps<NativePressableProps>['layout'];
  /** The app's press character, or a local override. @default the app's feel (smooth without a provider) */
  motion?: MotionOverride;
  /** Impact feedback on activation. Disable when a parent already provides feedback. @default true */
  haptics?: boolean;
  /** Classes merged after the base target and radius roles. @default undefined */
  className?: string;
  /** Native style escape hatch; caller transforms take precedence. @default undefined */
  style?: StyleProp<ViewStyle>;
};

/** Shared press scaling with interruption, cancellation, disabled and reduced-motion handling. */
export const Pressable = forwardRef<ComponentRef<typeof NativePressable>, PressableProps>(
  function Pressable(
    {
      motion: override,
      haptics = true,
      className,
      style,
      disabled,
      onPress,
      onPressIn,
      onPressOut,
      accessibilityState,
      ...props
    },
    ref,
  ) {
    const motion = useMotion('press', override);
    const feedback = useHaptics(haptics);
    const scale = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
    useEffect(() => {
      if (disabled || motion.reduced) scale.set(1);
    }, [disabled, motion.reduced, scale]);
    return (
      <AnimatedPressable
        {...props}
        ref={ref}
        disabled={disabled}
        accessibilityRole={props.accessibilityRole ?? 'button'}
        accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
        className={cn(
          'min-h-11 min-w-11 rounded-control ios:border-continuous disabled:opacity-50',
          className,
        )}
        style={[animatedStyle, style]}
        onPressIn={(event) => {
          if (disabled) return;
          scale.set(withSpring(motion.pressScale, motion.spring));
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          scale.set(withSpring(1, motion.spring));
          onPressOut?.(event);
        }}
        onPress={(event) => {
          if (disabled) return;
          feedback.impact();
          onPress?.(event);
        }}
      />
    );
  },
);
