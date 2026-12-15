// swipeui:selection-core@1.1.1
import { useCallback, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { pressDragIndexAt, usePressDragCallbacks } from '@/components/swipeui/lib/press-drag-shared';
import type { PressDragFrame, PressDragReleaseOptions } from '@/components/swipeui/lib/press-drag-shared';

export { pressDragIndexAt } from '@/components/swipeui/lib/press-drag-shared';
export type { PressDragFrame, PressDragReleaseOptions } from '@/components/swipeui/lib/press-drag-shared';

/** Squared distance (in points) a finger may wander before the hold counts as a scroll. */
const HOLD_TOLERANCE = 100;

/**
 * The phone implementation of hold, drag and release (split-button's proven recognizer): one
 * long-press recognizer that keeps tracking raw touch moves after it activates, including outside
 * the trigger, instead of relying on a delayed pan to keep producing updates. Before the hold
 * completes, moving more than 10pt fails it, so the screen still scrolls.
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
  const pointer = useSharedValue(-1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const pointX = useSharedValue(0);
  const pointY = useSharedValue(0);
  const setFrames = useCallback((next: readonly PressDragFrame[]) => frames.set(next), [frames]);
  const abort = useCallback(
    (manager: { end: () => void; fail: () => void }) => {
      'worklet';
      if (active.get()) {
        // End recognition without accepting the final coordinates.
        active.set(false);
        scheduleOnRN(finish, -1, false);
        manager.end();
      } else manager.fail();
    },
    [active, finish],
  );
  const gesture = useMemo(
    () =>
      Gesture.LongPress()
        .enabled(enabled)
        .minDuration(delay)
        // Keep tracking after activation, including outside the trigger. Before activation,
        // onTouchesMove enforces the usual hold tolerance.
        .maxDistance(Number.MAX_SAFE_INTEGER)
        .shouldCancelWhenOutside(false)
        .numberOfPointers(1)
        .withTestId(testID ? `${testID}-hold` : 'press-drag-release')
        .onTouchesDown((event, manager) => {
          const touch = event.allTouches[0];
          if (!touch || event.numberOfTouches !== 1) {
            abort(manager);
            return;
          }
          pointer.set(touch.id);
          startX.set(touch.absoluteX);
          startY.set(touch.absoluteY);
          pointX.set(local ? touch.x : touch.absoluteX);
          pointY.set(local ? touch.y : touch.absoluteY);
        })
        .onStart(() => {
          active.set(true);
          const index = pressDragIndexAt(frames.get(), pointX.get(), pointY.get());
          hovered.set(index);
          scheduleOnRN(begin, index);
        })
        .onTouchesMove((event, manager) => {
          const touch = event.allTouches.find((entry) => entry.id === pointer.get());
          if (!touch || event.numberOfTouches !== 1) {
            abort(manager);
            return;
          }
          const x = local ? touch.x : touch.absoluteX;
          const y = local ? touch.y : touch.absoluteY;
          pointX.set(x);
          pointY.set(y);
          if (!active.get()) {
            const dx = touch.absoluteX - startX.get();
            const dy = touch.absoluteY - startY.get();
            if (dx * dx + dy * dy > HOLD_TOLERANCE) manager.fail();
            return;
          }
          const index = pressDragIndexAt(frames.get(), x, y);
          if (index === hovered.get()) return;
          hovered.set(index);
          scheduleOnRN(cross, index);
        })
        .onEnd((event, success) => {
          if (!active.get()) return;
          const index = pressDragIndexAt(
            frames.get(),
            local ? event.x : event.absoluteX,
            local ? event.y : event.absoluteY,
          );
          active.set(false);
          scheduleOnRN(finish, index, success);
        })
        .onFinalize((_event, success) => {
          if (!active.get()) return;
          active.set(false);
          if (!success) scheduleOnRN(finish, -1, false);
        }),
    [
      abort,
      active,
      begin,
      cross,
      delay,
      enabled,
      finish,
      frames,
      hovered,
      local,
      pointX,
      pointY,
      pointer,
      startX,
      startY,
      testID,
    ],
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
