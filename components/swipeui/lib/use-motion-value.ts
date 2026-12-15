// swipeui:motion@1.2.0
import { useEffect, useRef } from 'react';
import { useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride, MotionRole } from '@/components/swipeui/lib/motion';

/** An interruptible role spring. Completion runs on JS only after an actual target change settles. */
export function useMotionValue(
  target: number,
  role: MotionRole,
  override?: MotionOverride,
  onSettled?: () => void,
) {
  const { spring } = useMotion(role, override);
  const value = useSharedValue(target);
  const previous = useRef(target);
  const pending = useRef(false);
  useEffect(() => {
    if (previous.current !== target) pending.current = true;
    previous.current = target;
    let active = true;
    const finish = () => {
      if (!active || !pending.current) return;
      pending.current = false;
      onSettled?.();
    };
    value.set(
      withSpring(target, spring, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(finish);
      }),
    );
    return () => {
      active = false;
    };
  }, [target, spring, value, onSettled]);
  return value;
}
