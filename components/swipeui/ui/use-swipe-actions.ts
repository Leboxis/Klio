// swipeui:swipe-actions@1.3.0
import { useCallback, useState } from 'react';
import { I18nManager } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';

/** Gesture state for a row; callbacks occur at gesture boundaries, never on each frame. */
export function useSwipeActions({
  startCount,
  endCount,
  actionWidth,
  disabled,
  canFullStart,
  canFullEnd,
  onFullSwipe,
  motion,
  testID,
}: {
  startCount: number;
  endCount: number;
  actionWidth: number;
  disabled?: boolean;
  canFullStart: boolean;
  canFullEnd: boolean;
  onFullSwipe: (side: 'start' | 'end') => void;
  motion?: MotionOverride;
  testID?: string;
}) {
  const [openSide, setOpenSide] = useState<'start' | 'end' | null>(null);
  const [width, setWidth] = useState(0);
  const offset = useSharedValue(0);
  const origin = useSharedValue(0);
  const snap = useSharedValue(0);
  const { spring } = useMotion('drag', motion);
  const sign = I18nManager.isRTL ? -1 : 1;
  const close = useCallback(() => {
    snap.set(0);
    offset.set(withSpring(0, spring));
    setOpenSide(null);
  }, [snap, offset, spring]);
  const revealStyle = useAnimatedStyle(() => ({ opacity: Math.abs(offset.get()) > 0.01 ? 1 : 0 }));
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() * sign }] }));
  const gesture = Gesture.Pan()
    .enabled(!disabled)
    .activeOffsetX([-8, 8])
    .failOffsetY([-8, 8])
    .withTestId(testID ? `${testID}-pan` : 'swipe-actions-pan')
    .onStart(() => {
      origin.set(offset.get());
    })
    .onUpdate((event) => {
      const next = origin.get() + event.translationX * sign;
      const maxStart = startCount ? Math.max(width, startCount * actionWidth) : 0;
      const maxEnd = endCount ? Math.max(width, endCount * actionWidth) : 0;
      offset.set(Math.max(-maxEnd, Math.min(maxStart, next)));
    })
    .onEnd((event, success) => {
      if (!success) return;
      const next = offset.get();
      const side = next > 0 ? 'start' : 'end';
      const full =
        width > 0 &&
        Math.abs(next) >= width * 0.8 &&
        (side === 'start' ? canFullStart : canFullEnd);
      const count = side === 'start' ? startCount : endCount;
      const opened = Math.abs(next) > actionWidth / 2 && count > 0;
      const target = full || !opened ? 0 : (side === 'start' ? 1 : -1) * count * actionWidth;
      snap.set(target);
      offset.set(withSpring(target, { ...spring, velocity: event.velocityX * sign }));
      scheduleOnRN(setOpenSide, target === 0 ? null : side);
      if (full) scheduleOnRN(onFullSwipe, side);
    })
    .onFinalize((_event, success) => {
      if (!success) offset.set(withSpring(snap.get(), spring));
    });
  return { gesture, style, revealStyle, openSide, setWidth, close };
}
