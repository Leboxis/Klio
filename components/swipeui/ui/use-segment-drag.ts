// swipeui:segmented-control@2.3.0
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue, withSpring } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useMotion } from '@/components/swipeui/lib/motion';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
/** Legacy uniform drag, also used by GlassSegmented. Optional blocking lets a held picker own the touch. */
export function useSegmentDrag(
  index: number,
  size: number,
  count: number,
  onSelect: (index: number) => void,
  onSettled: () => void,
  disabled?: boolean,
  motion?: MotionOverride,
  testID?: string,
  blocked?: SharedValue<boolean>,
) {
  const { spring } = useMotion('select', motion);
  const offset = useSharedValue(index * size),
    start = useSharedValue(0),
    velocity = useSharedValue(0),
    active = useSharedValue(false),
    current = useSharedValue(index);
  const [revision, setRevision] = useState(0);
  const latest = useRef(onSelect);
  useEffect(() => {
    latest.current = onSelect;
    current.set(index);
  }, [current, index, onSelect]);
  const finish = useCallback((next: number) => {
    latest.current(next);
    setRevision((n) => n + 1);
  }, []);
  const previous = useRef({ index, size });
  useEffect(() => {
    let alive = true;
    const resize = previous.current.index === index && previous.current.size !== size;
    previous.current = { index, size };
    const settled = () => {
      if (alive) onSettled();
    };
    offset.set(
      withSpring(
        index * size,
        { ...spring, velocity: velocity.get(), ...(resize ? { duration: 0 } : {}) },
        (finished) => {
          if (finished) scheduleOnRN(settled);
        },
      ),
    );
    velocity.set(0);
    return () => {
      alive = false;
    };
  }, [index, size, spring, offset, velocity, onSettled, revision]);
  const sign = I18nManager.isRTL ? -1 : 1;
  /* eslint-disable react-hooks/refs -- finish reads its latest callback only after the worklet schedules it on RN. */
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled && count > 1 && size > 0)
        .withTestId(testID ? `${testID}-pan` : 'segmented-control-pan')
        .activeOffsetX([-8, 8])
        .failOffsetY([-12, 12])
        .onStart(() => {
          if (blocked?.get()) return;
          active.set(true);
          start.set(offset.get());
        })
        .onUpdate((event) => {
          if (!active.get() || blocked?.get()) return;
          offset.set(
            Math.max(0, Math.min((count - 1) * size, start.get() + sign * event.translationX)),
          );
        })
        .onEnd((event, success) => {
          if (!success || !active.get() || blocked?.get()) return;
          velocity.set(sign * event.velocityX);
          const end = Number.isFinite(event.translationX)
            ? start.get() + sign * event.translationX
            : offset.get();
          scheduleOnRN(
            finish,
            Math.max(
              0,
              Math.min(count - 1, Math.round((end + sign * event.velocityX * 0.08) / size)),
            ),
          );
        })
        .onFinalize((_event, success) => {
          if (!active.get()) return;
          active.set(false);
          if (blocked?.get()) return;
          if (!success) offset.set(withSpring(current.get() * size, spring));
        }),
    [
      active,
      blocked,
      count,
      current,
      disabled,
      finish,
      offset,
      sign,
      size,
      spring,
      start,
      testID,
      velocity,
    ],
  );
  /* eslint-enable react-hooks/refs */
  return { offset, gesture, dragging: active };
}
