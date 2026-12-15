// swipeui:selection-core@1.1.1
import { useCallback, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { pressDragIndexAt, usePressDragCallbacks } from '@/components/swipeui/lib/press-drag-shared';
import type { PressDragFrame, PressDragReleaseOptions } from '@/components/swipeui/lib/press-drag-shared';

export { pressDragIndexAt } from '@/components/swipeui/lib/press-drag-shared';
export type { PressDragFrame, PressDragReleaseOptions } from '@/components/swipeui/lib/press-drag-shared';

/**
 * Hold the trigger to open its list, drag over the rows (the hovered row is reported once per
 * change, for a highlight and a tick), and release to pick. Releasing outside every row cancels.
 * Row frames are window coordinates, set with `setFrames` once the list is placed. This is the
 * pointer implementation (the web); phones resolve `use-press-drag-release.native.ts`. Gesture
 * state stays on the UI thread; JavaScript never reads back a shared value it just wrote.
 */
export function usePressDragRelease({
  enabled,
  delay = 350,
  onOpen,
  onHover,
  onPick,
  onCancel,
  coordinates = 'window',
  testID,
}: PressDragReleaseOptions) {
  const local = coordinates === 'local';
  const callbacks = usePressDragCallbacks({ onOpen, onHover, onPick, onCancel });
  const { begin, cross, finish } = callbacks;
  const frames = useSharedValue<readonly PressDragFrame[]>([]);
  const active = useSharedValue(false);
  const hovered = useSharedValue(-1);
  const setFrames = useCallback((next: readonly PressDragFrame[]) => frames.set(next), [frames]);
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .minDistance(0)
        .activateAfterLongPress(delay)
        .withTestId(testID ? `${testID}-hold` : 'press-drag-release')
        .onStart((event) => {
          active.set(true);
          const index = pressDragIndexAt(
            frames.get(),
            local ? event.x : event.absoluteX,
            local ? event.y : event.absoluteY,
          );
          hovered.set(index);
          scheduleOnRN(begin, index);
        })
        .onUpdate((event) => {
          const index = pressDragIndexAt(
            frames.get(),
            local ? event.x : event.absoluteX,
            local ? event.y : event.absoluteY,
          );
          if (index === hovered.get()) return;
          hovered.set(index);
          scheduleOnRN(cross, index);
        })
        .onEnd((event, success) => {
          // Recompute on lift, including leaving the panel.
          const index = pressDragIndexAt(
            frames.get(),
            local ? event.x : event.absoluteX,
            local ? event.y : event.absoluteY,
          );
          active.set(false);
          scheduleOnRN(finish, index, success);
        })
        .onFinalize((_event, success) => {
          // Failed recognizers finalize on ordinary taps too: only a started hold ends here.
          if (!active.get()) return;
          active.set(false);
          if (!success) scheduleOnRN(finish, -1, false);
        }),
    [active, begin, cross, delay, enabled, finish, frames, hovered, local, testID],
  );
  return {
    gesture,
    holding: callbacks.holding,
    hovered: callbacks.hovered,
    setFrames,
    resetPress: callbacks.resetPress,
    wasConsumed: callbacks.wasConsumed,
  };
}
