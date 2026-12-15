// swipeui:selection-core@1.1.1
import { useEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { paintIndexAt, usePaintCallbacks } from '@/components/swipeui/lib/paint-shared';
import type { PaintSelectOptions } from '@/components/swipeui/lib/paint-shared';

export { paintIndexAt } from '@/components/swipeui/lib/paint-shared';
export type { PaintMode, PaintSelectOptions } from '@/components/swipeui/lib/paint-shared';

const NONE: readonly boolean[] = [];

/**
 * Hold an item, then drag across others to turn a run of them on (or off: the first item
 * decides). Each newly entered item is reported once, on the UI thread's comparison, so a fast
 * drag gives one call (and one tick) per item, never one per frame. Painting starts after a hold,
 * because a plain vertical pan is the page scroll. Put the gesture on the container whose
 * coordinates the frames use. This is the pointer implementation; phones resolve
 * `use-paint-select.native.ts`.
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
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .minDistance(0)
        .activateAfterLongPress(delay)
        .withTestId(testID ? `${testID}-paint` : 'paint-select')
        .onStart((event) => {
          active.set(true);
          const index = paintIndexAt(frames.get(), locked.get(), event.x, event.y);
          last.set(index);
          scheduleOnRN(enter, index);
        })
        .onUpdate((event) => {
          const index = paintIndexAt(frames.get(), locked.get(), event.x, event.y);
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
    [active, delay, enabled, end, enter, frames, last, locked, testID],
  );
  return { gesture, painting };
}
