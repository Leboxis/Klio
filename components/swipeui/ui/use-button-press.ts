// swipeui:button@2.4.1
import { useCallback } from 'react';
import { I18nManager } from 'react-native';
import { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

/** How far, in points, a nudging trailing icon travels while pressed. */
const NUDGE_DISTANCE = 3;
/** How far a plain (text-only) label dims while pressed. */
const PLAIN_DIM = 0.45;

export type ButtonPressOptions = {
  /** Fade a wash over the surface (or dim a plain label) while pressed. */
  wash: boolean;
  /** The wash's strongest opacity. */
  washOpacity: number;
  /** A text-only button dims its label instead of washing a surface. */
  plain: boolean;
  /** Slide the trailing icon forward while pressed. */
  nudge: boolean;
  /** Local motion override. */
  motion?: MotionOverride;
};

/**
 * Press feedback that runs on the UI thread: a wash over the surface (timed on the press role's
 * fade, so it still shows under Reduce Motion) and a trailing-icon nudge (on the press spring,
 * dropped under Reduce Motion). The nudge follows the reading direction.
 */
export function useButtonPress({ wash, washOpacity, plain, nudge, motion }: ButtonPressOptions) {
  const press = useMotion('press', motion);
  const pressed = useSharedValue(0);
  const push = useSharedValue(0);
  const direction = I18nManager.isRTL ? -1 : 1;
  const washStyle = useAnimatedStyle(() => ({ opacity: pressed.get() * washOpacity }));
  const contentStyle = useAnimatedStyle(() => ({
    opacity: plain ? 1 - pressed.get() * PLAIN_DIM : 1,
  }));
  const nudgeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: push.get() * NUDGE_DISTANCE * direction }],
  }));
  const onPressIn = useCallback(() => {
    if (wash) pressed.set(withTiming(1, press.fade));
    if (nudge && !press.reduced) push.set(withSpring(1, press.spring));
  }, [nudge, press, pressed, push, wash]);
  const onPressOut = useCallback(() => {
    pressed.set(withTiming(0, press.exit));
    push.set(withSpring(0, press.spring));
  }, [press, pressed, push]);
  return { washStyle, contentStyle, nudgeStyle, onPressIn, onPressOut };
}
