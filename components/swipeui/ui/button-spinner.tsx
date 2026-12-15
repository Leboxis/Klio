// swipeui:button@2.4.1
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

/** Turns per ambient period, so the ring feels busy rather than lazy. */
const TURNS = 2;
/** Where a still ring rests under Reduce Motion, as a share of a turn. */
const STILL_TURN = 0.125;

export type ButtonSpinnerProps = {
  /** Ring colour, usually the button's label colour. */
  color: string;
  /** Diameter in points. @default 18 */
  size?: number;
  /** Local motion override; the turn follows the ambient role. */
  motion?: MotionOverride;
  /** Test identifier. */
  testID?: string;
};

/**
 * A thin ring with a bright arc that turns at a steady speed, drawn the same on iOS, Android and
 * the web (the platform activity indicators differ). Reduce Motion shows it still.
 */
export function ButtonSpinner({ color, size = 18, motion: override, testID }: ButtonSpinnerProps) {
  const ambient = useMotion('ambient', override);
  const turn = useSharedValue(STILL_TURN);
  useEffect(() => {
    cancelAnimation(turn);
    if (ambient.reduced) {
      turn.set(STILL_TURN);
      return;
    }
    turn.set(0);
    turn.set(
      withRepeat(withTiming(TURNS, { ...ambient.timing, easing: ambient.fade.easing }), -1, false),
    );
    return () => cancelAnimation(turn);
  }, [ambient, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  const box = { width: size, height: size };
  return (
    <View accessible={false} style={box} testID={testID}>
      <View
        className="absolute inset-0 rounded-full border-2"
        style={{ borderColor: color, opacity: 0.25 }}
      />
      <Animated.View
        className="absolute inset-0 rounded-full border-2"
        style={[{ borderColor: 'transparent', borderTopColor: color }, spin]}
      />
    </View>
  );
}
