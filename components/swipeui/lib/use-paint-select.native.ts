// swipeui:selection-core@1.1.1
import { useCallback, useEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { paintIndexAt, usePaintCallbacks } from '@/components/swipeui/lib/paint-shared';
import type { PaintSelectOptions } from '@/components/swipeui/lib/paint-shared';

export { paintIndexAt } from '@/components/swipeui/lib/paint-shared';
export type { PaintMode, PaintSelectOptions } from '@/components/swipeui/lib/paint-shared';

const NONE: readonly boolean[] = [];
/** Squared distance (in points) a finger may wander before the hold counts as a scroll. */
const HOLD_TOLERANCE = 100;

/**
 * The phone implementation of paint-select: one long-press recognizer that follows raw touch moves
 * after it activates (the recognizer split-button's hold-drag proved on a device), so painting
 * keeps receiving the finger. Moving more than 10pt before the hold completes fails it, so the
 * list still scrolls.
 */
export function usePaintSelect({
  enabled,
  frames,
  blocked = NONE,
  delay = 300,
  isSelected,
  onPaint,
  onPaintStart,
  onPaintEnd,
  testID,
}: PaintSelectOptions) {
  const { painting, enter, end } = usePaintCallbacks({
    isSelected,
    onPaint,
    onPaintStart,
    onPaintEnd,
  });
  const locked = useSharedValue<readonly boolean[]>(blocked);
  useEffect(() => {
    locked.set(blocked);
  }, [blocked, locked]);
  const last = useSharedValue(-1);
  const active = useSharedValue(false);
  const pointer = useSharedValue(-1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const stop = useCallback(
    (manager: { end: () => void; fail: () => void }) => {
      'worklet';
      if (active.get()) manager.end();
      else manager.fail();
    },
    [active],
  );
  const gesture = useMemo(
    () =>
      Gesture.LongPress()
        .enabled(enabled)
        .minDuration(delay)
        .maxDistance(Number.MAX_SAFE_INTEGER)
        .shouldCancelWhenOutside(false)
        .numberOfPointers(1)
        .withTestId(testID ? `${testID}-paint` : 'paint-select')
        .onTouchesDown((event, manager) => {
          const touch = event.allTouches[0];
          if (!touch || event.numberOfTouches !== 1) {
            stop(manager);
            return;
          }
          pointer.set(touch.id);
          startX.set(touch.absoluteX);
          startY.set(touch.absoluteY);
          x.set(touch.x);
          y.set(touch.y);
        })
        .onStart(() => {
          active.set(true);
          const index = paintIndexAt(frames.get(), locked.get(), x.get(), y.get());
          last.set(index);
          scheduleOnRN(enter, index);
        })
        .onTouchesMove((event, manager) => {
          const touch = event.allTouches.find((entry) => entry.id === pointer.get());
          if (!touch || event.numberOfTouches !== 1) {
            stop(manager);
            return;
          }
          if (!active.get()) {
            const dx = touch.absoluteX - startX.get();
            const dy = touch.absoluteY - startY.get();
            if (dx * dx + dy * dy > HOLD_TOLERANCE) manager.fail();
            x.set(touch.x);
            y.set(touch.y);
            return;
          }
          const index = paintIndexAt(frames.get(), locked.get(), touch.x, touch.y);
          if (index < 0 || index === last.get()) return;
          last.set(index);
          scheduleOnRN(enter, index);
        })
        .onFinalize(() => {
          if (!active.get()) return;
          active.set(false);
          last.set(-1);
          scheduleOnRN(end);
        }),
    [
      active,
      delay,
      enabled,
      end,
      enter,
      frames,
      last,
      locked,
      pointer,
      startX,
      startY,
      stop,
      testID,
      x,
      y,
    ],
  );
  return { gesture, painting };
}
